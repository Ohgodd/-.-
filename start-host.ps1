$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Test-SiteUrl([string]$Url) {
    try {
        return (Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 2).StatusCode -eq 200
    } catch { return $false }
}

function Test-DockerReady {
    try {
        docker info *> $null
        return $LASTEXITCODE -eq 0
    } catch { return $false }
}

function Invoke-Checked([string]$Command, [string[]]$CommandArgs) {
    $previousPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & $Command @CommandArgs
        $commandExitCode = $LASTEXITCODE
    } finally { $ErrorActionPreference = $previousPreference }
    if ($commandExitCode -ne 0) { throw "$Command failed (exit $commandExitCode). See the output above." }
}

function Assert-VolunteerRoute([string]$BaseUrl) {
    # An empty payload must reach the actual handler and fail validation, not 404.
    try {
        Invoke-WebRequest -UseBasicParsing "$BaseUrl/api/v1/auth/register-volunteer" -Method Post -ContentType 'application/x-www-form-urlencoded' -Body 'payload=%7B%7D' -TimeoutSec 10 | Out-Null
    } catch {
        if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 422) { return }
        throw "Volunteer registration is unavailable at $BaseUrl : $($_.Exception.Message)"
    }
    throw "Unexpected response from volunteer registration at $BaseUrl"
}

try {
    if (-not (Test-DockerReady)) {
        Write-Host 'Starting Docker Desktop...'
        Start-Process -FilePath "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe" -WindowStyle Hidden
        $dockerReady = $false
        for ($attempt = 0; $attempt -lt 60; $attempt++) {
            Start-Sleep -Seconds 2
            if (Test-DockerReady) { $dockerReady = $true; break }
        }
        if (-not $dockerReady) { throw 'Docker did not start. Open Docker Desktop and run this command again.' }
    }
    Write-Host 'Updating backend and applying migrations...'
    Invoke-Checked docker @('compose', '--env-file', 'backend/.env', 'up', '-d', '--build')
    $apiReady = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        if (Test-SiteUrl 'http://127.0.0.1:18000/api/v1/health/ready') { $apiReady = $true; break }
        Start-Sleep -Seconds 2
    }
    if (-not $apiReady) { throw 'API did not become ready. Check docker compose logs api.' }
    Assert-VolunteerRoute 'http://127.0.0.1:18000'

    Write-Host 'Updating frontend...'
    Invoke-Checked npm.cmd @('run', 'build')
    if (-not (Test-SiteUrl 'http://127.0.0.1:4173')) {
        $logDirectory = Join-Path $PSScriptRoot 'artifacts\tunnel'
        New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
        $preview = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList @('node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDirectory 'preview.stdout.log') -RedirectStandardError (Join-Path $logDirectory 'preview.stderr.log') -PassThru
        $preview.Id | Set-Content -LiteralPath (Join-Path $logDirectory 'preview.pid')
        $frontendReady = $false
        for ($attempt = 0; $attempt -lt 15; $attempt++) {
            if (Test-SiteUrl 'http://127.0.0.1:4173/api/v1/health/ready') { $frontendReady = $true; break }
            Start-Sleep -Seconds 1
        }
        if (-not $frontendReady) { throw 'Frontend did not start. Check artifacts/tunnel/preview.stderr.log.' }
    }

    if (-not (Test-SiteUrl 'http://127.0.0.1:4173/api/v1/health/ready')) { throw 'Frontend cannot reach the API. Check artifacts/tunnel/preview.stderr.log.' }
    Assert-VolunteerRoute 'http://127.0.0.1:4173'

    try {
        $tunnels = Invoke-RestMethod 'http://127.0.0.1:4040/api/tunnels' -TimeoutSec 2
        $existing = $tunnels.tunnels | Where-Object { $_.config.addr -match '^(http://)?(127\.0\.0\.1|localhost):4173/?$' -and $_.proto -eq 'https' } | Select-Object -First 1
    } catch { $existing = $null }
    if ($existing) {
        Write-Host "Already running: $($existing.public_url)" -ForegroundColor Green
        exit 0
    }

    $ngrok = Get-Command ngrok.exe -ErrorAction SilentlyContinue
    $ngrokPath = if ($ngrok) { $ngrok.Source } else { Join-Path $env:USERPROFILE 'Downloads\ngrok.exe' }
    if (-not (Test-Path -LiteralPath $ngrokPath)) { throw 'ngrok.exe was not found in PATH or Downloads.' }
    Write-Host 'Starting ngrok. Share the HTTPS URL below. Ctrl+C stops the public tunnel.' -ForegroundColor Green
    & $ngrokPath http http://127.0.0.1:4173 --host-header=rewrite --inspect=false
    exit $LASTEXITCODE
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
