const { chromium } = require('./browser-tools/node_modules/playwright')
const assert = require('node:assert/strict')
const path = require('node:path')

async function main() {
  const browser = await chromium.launch({ executablePath: path.join(process.env.LOCALAPPDATA, 'ms-playwright/chromium-1248/chrome-win64/chrome.exe'), headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1536, height: 1024 } })
    const origin = 'http://127.0.0.1:5175'
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const stamp = Date.now()
    const response = await page.request.post(origin + '/api/v1/auth/register', { data: {
      first_name: 'Алина', last_name: 'Соколова', birth_date: '2000-05-12', city: 'Москва',
      email: `photos${stamp}@example.com`, phone: '+79' + String(stamp).slice(-9),
      password: 'PhotosTest123', role: 'applicant', consent_data: true, consent_rules: true,
    } })
    assert.equal(response.status(), 201)
    const auth = await response.json()
    await page.addInitScript(token => sessionStorage.setItem('imyu_access_token', token), auth.access_token)
    await page.goto(origin + '/dashboard/applications/new')
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
    await page.waitForFunction(() => !document.querySelector('input[type="file"]')?.disabled)
    const fixtures = await page.evaluate(() => {
      const make = (title, type, from, to, portrait) => {
        const canvas = document.createElement('canvas')
        canvas.width = portrait ? 650 : 1100; canvas.height = portrait ? 900 : 700
        const ctx = canvas.getContext('2d')
        const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
        gradient.addColorStop(0, from); gradient.addColorStop(1, to)
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = '#ffffffee'; ctx.fillRect(70, 70, canvas.width - 140, canvas.height - 140)
        ctx.fillStyle = '#49356e'; ctx.font = 'bold 36px Arial'; ctx.fillText(title, 100, 145)
        ctx.font = '19px Arial'; ctx.fillStyle = '#837393'; ctx.fillText('Пример для проверки вложений', 100, 187)
        for (let i = 0; i < 6; i++) { ctx.fillStyle = i === 5 ? from : '#e7dfed'; ctx.fillRect(100, 240 + i * 42, (canvas.width - 210) * (i === 5 ? .55 : 1), i === 5 ? 30 : 10) }
        return canvas.toDataURL(type).split(',')[1]
      }
      return [make('Трудовой договор', 'image/png', '#b69bfa', '#e8ddff'), make('Квитанция об оплате', 'image/jpeg', '#a5cfb8', '#e5f6ed', true), make('Переписка с работодателем', 'image/png', '#9dc7fb', '#e0edff')]
    })
    const photos = [
      { name: 'Трудовой договор.PNG', mimeType: 'image/png', buffer: Buffer.from(fixtures[0], 'base64') },
      { name: 'Квитанция.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(fixtures[1], 'base64') },
      { name: 'Переписка.png', mimeType: 'image/png', buffer: Buffer.from(fixtures[2], 'base64') },
    ]
    await page.locator('[name="title"]').fill('Консультация по трудовому договору')
    await page.locator('textarea[name="description"]').fill('Прилагаю фотографии документов и переписки. Прошу разъяснить условия договора и порядок защиты моих прав.')
    await page.locator('input[type="file"]').setInputFiles([...photos, { name: 'Заявление.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\ntest document') }])
    assert.equal(await page.locator('.lk-photo-tile img').count(), 3)
    await page.getByRole('button', { name: 'Удалить Переписка.png', exact: true }).click()
    assert.equal(await page.locator('.lk-photo-tile img').count(), 2)
    await page.locator('input[type="file"]').setInputFiles(photos[2])
    await page.locator('[name="consent_data"]').check()
    await page.waitForFunction(() => [...document.querySelectorAll('.lk-photo-tile img')].every(img => img.complete && img.naturalWidth > 0))
    await page.screenshot({ path: path.join(__dirname, 'lk-photo-upload.png'), fullPage: true })
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
    assert.equal(await page.locator('.lk-review .lk-photo-tile img').count(), 3)
    const saved = page.waitForResponse(r => r.url().endsWith('/api/v1/applications') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Подтвердить и отправить' }).click()
    const submission = await saved
    assert.equal(submission.status(), 201)
    const application = await submission.json()
    assert.equal(application.attachments.length, 4)
    await page.getByRole('link', { name: 'Перейти к моим обращениям' }).click()
    await page.getByRole('link', { name: 'Подробнее' }).click()
    await page.getByRole('heading', { name: 'Прикреплённые фотографии' }).waitFor()
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll('.lk-photo-gallery img')]
      return images.length === 4 && images.every(img => img.complete && img.naturalWidth > 0)
    })
    assert.equal(await page.locator('.lk-downloads button').count(), 1)
    const activeIndex = () => page.locator('.lk-photo-thumbnails>button[aria-pressed="true"]').getAttribute('data-index')
    await page.getByRole('button', { name: 'Следующая фотография', exact: true }).click()
    assert.equal(await activeIndex(), '1')
    await page.getByRole('button', { name: 'Показать фото 3:' }).click()
    assert.equal(await activeIndex(), '2')
    await page.locator('.lk-photo-stage').focus(); await page.locator('.lk-photo-stage').press('ArrowLeft')
    assert.equal(await activeIndex(), '1')
    await page.getByRole('button', { name: 'Показать фото 1:' }).click()
    assert.equal(await activeIndex(), '0')
    await page.getByRole('button', { name: 'Предыдущая фотография' }).click()
    assert.equal(await activeIndex(), '2')
    await page.getByRole('button', { name: 'Показать фото 2:' }).click()
    const name = await page.locator('.lk-photo-caption strong').innerText()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Скачать фото', exact: true }).click()
    assert.equal((await download).suggestedFilename(), name)
    await page.screenshot({ path: path.join(__dirname, 'lk-photo-gallery-desktop.png'), fullPage: true })
    for (const width of [320, 390, 768, 1024]) {
      await page.setViewportSize({ width, height: 844 })
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `horizontal overflow at ${width}`)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: path.join(__dirname, 'lk-photo-gallery-mobile.png'), fullPage: true })
    await page.reload()
    await page.waitForFunction(() => document.querySelector('.lk-photo-stage>img')?.naturalWidth > 0)
    const foreign = await page.request.post(origin + '/api/v1/auth/register', { data: {
      first_name: 'Иван', last_name: 'Петров', birth_date: '2000-01-01', city: 'Москва',
      email: `other${stamp}@example.com`, phone: '+78' + String(stamp).slice(-9), password: 'OtherTest123',
      consent_data: true, consent_rules: true,
    } })
    const other = await foreign.json()
    const photo = application.attachments.find(file => file.content_type === 'image/png')
    const denied = await page.request.get(origin + `/api/v1/applications/${application.id}/files/${photo.id}`, { headers: { Authorization: `Bearer ${other.access_token}` } })
    assert.equal(denied.status(), 404)
    await page.route('**/api/v1/applications/upload-quota', route => route.fulfill({ json: { uploads_allowed: false, remaining_bytes: 0, growth_limit_bytes: 1073741824 } }))
    await page.goto(origin + '/dashboard/applications/new')
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
    await page.getByRole('status').filter({ hasText: 'Лимит хранения исчерпан' }).waitFor()
    assert(await page.locator('input[type="file"]').isDisabled())
    await page.locator('[name="title"]').fill('Обращение без вложений')
    await page.locator('textarea[name="description"]').fill('Проверка подачи обращения при отключённой загрузке файлов.')
    await page.locator('[name="consent_data"]').check()
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
    await page.getByRole('button', { name: 'Подтвердить и отправить' }).click()
    await page.getByRole('heading', { name: 'Обращение отправлено' }).waitFor()
    assert.deepEqual(errors, [])
    console.log('PASS: photos, gallery, private access, responsive widths, disabled uploads at quota limit, text-only submission still works')
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exit(1) })
