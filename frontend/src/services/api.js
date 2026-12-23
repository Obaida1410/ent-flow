// =========================================================
// api.js
// Every call to the backend goes through this file. Pages never call
// fetch() directly.
//
// Sign-in flow:
// - The access token lives only in memory (never in localStorage).
// - The refresh token is an httpOnly cookie the browser sends to
//   /api/auth/refresh by itself; page scripts cannot read it.
// - When a request answers 401, we refresh once and retry. If refresh
//   fails the session is over and onSessionEnded() is called.
// =========================================================

let accessToken = null
let refreshing = null
let onSessionEnded = () => {}

export function setSessionEndedHandler(handler) {
  onSessionEnded = handler
}

export function setAccessToken(token) {
  accessToken = token
}

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

async function parse(response) {
  const type = response.headers.get('content-type') || ''
  const body = type.includes('application/json') ? await response.json() : await response.text()
  if (!response.ok) {
    const message = (body && body.error) || `Request failed (${response.status})`
    throw new ApiError(response.status, message, body && body.details)
  }
  return body
}

// Gets a new access token using the refresh cookie. Only one refresh runs at a time.
export function refreshSession() {
  if (!refreshing) {
    refreshing = fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
      .then(parse)
      .then((data) => {
        accessToken = data.accessToken
        return data
      })
      .finally(() => { refreshing = null })
  }
  return refreshing
}

// v2.7: one id per browser tab, so live updates can skip this tab's own changes
export const clientId = (globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

async function request(method, path, { body, form, raw = false, retry = true } = {}) {
  const headers = { 'X-Client-Id': clientId }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  let payload
  if (form) payload = form
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  let response
  try {
    response = await fetch('/api' + path, { method, headers, body: payload, credentials: 'same-origin' })
  } catch {
    // The browser could not reach the backend at all (server stopped, no network).
    // Show a clear message instead of the browser's "Failed to fetch".
    throw new ApiError(0, 'Cannot reach the ENT Flow server. Check that it is running (npm start or npm run dev) and try again.')
  }

  if (response.status === 401 && retry && !path.startsWith('/auth/')) {
    try {
      await refreshSession()
    } catch {
      accessToken = null
      onSessionEnded()
      throw new ApiError(401, 'Your session has ended. Please sign in again.')
    }
    return request(method, path, { body, form, raw, retry: false })
  }
  if (raw) {
    if (!response.ok) await parse(response)
    return response
  }
  return parse(response)
}

const query = (params = {}) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  return entries.length ? '?' + new URLSearchParams(entries).toString() : ''
}

export const api = {
  get: (path, params) => request('GET', path + query(params)),
  post: (path, body) => request('POST', path, { body }),
  put: (path, body) => request('PUT', path, { body }),
  patch: (path, body) => request('PATCH', path, { body }),
  del: (path) => request('DELETE', path),
  upload: (path, form) => request('POST', path, { form }),
  raw: (path) => request('GET', path, { raw: true }),
}

// ---------- Auth ----------
export const authApi = {
  async login(username, password) {
    const data = await request('POST', '/auth/login', { body: { username, password }, retry: false })
    accessToken = data.accessToken
    return data
  },
  async logout() {
    try { await request('POST', '/auth/logout', { retry: false }) } finally { accessToken = null }
  },
  me: () => api.get('/auth/me'),
  changePassword: (currentPassword, newPassword) => api.post('/auth/change-password', { currentPassword, newPassword }),
  registerPatient: (body) => request('POST', '/auth/register-patient', { body, retry: false }),
}

// Opens a protected file (document picture, PDF) in a new tab.
// Files need the access token, so they are fetched and shown as a blob.
export async function openProtectedFile(url) {
  const response = await request('GET', url.replace(/^\/api/, ''), { raw: true })
  const blob = await response.blob()
  window.open(URL.createObjectURL(blob), '_blank', 'noopener')
}

export async function fileObjectUrl(url) {
  const response = await request('GET', url.replace(/^\/api/, ''), { raw: true })
  return URL.createObjectURL(await response.blob())
}

// Saves a response (CSV export) as a file
export async function downloadFile(path, filename) {
  const response = await request('GET', path, { raw: true })
  const blob = await response.blob()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}
