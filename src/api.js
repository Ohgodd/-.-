const TOKEN_KEY = 'imyu_access_token'
const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1'

export const getToken = () => sessionStorage.getItem(TOKEN_KEY)
export const clearToken = () => sessionStorage.removeItem(TOKEN_KEY)
export const saveAuth = (auth) =>
  sessionStorage.setItem(TOKEN_KEY, auth.access_token)

export async function api(path, { body, ...options } = {}) {
  const headers = new Headers(options.headers)
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (body && !(body instanceof FormData))
    headers.set('Content-Type', 'application/json')
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      body:
        body instanceof FormData
          ? body
          : body
            ? JSON.stringify(body)
            : undefined,
    })
  } catch {
    throw new Error(
      'Не удалось связаться с сервером. Проверьте соединение и повторите попытку.',
    )
  }
  if (response.status === 401 && !path.startsWith('/auth/')) {
    clearToken()
    location.assign('/login')
    throw new Error('Сессия истекла. Войдите снова.')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    const detail = data.detail
    throw new Error(
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail.map((e) => e.msg).join('. ')
          : 'Сервер временно недоступен. Повторите попытку позже.',
    )
  }
  if (response.status === 204) return null
  if (options.download) return response.blob()
  return response.json()
}

export async function downloadFile(applicationId, file) {
  const blob = await api(`/applications/${applicationId}/files/${file.id}`, {
    download: true,
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = file.filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
