// Test helpers: every test file gets its own empty database in a temp
// folder and the app listening on a random port.
const fs = require('fs')
const os = require('os')
const path = require('path')

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'entflow-test-'))
process.env.DATA_DIR = dataDir
process.env.UPLOAD_DIR = path.join(dataDir, 'uploads')
process.env.BCRYPT_ROUNDS = '4' // fast hashing in tests only
// Tests never call the real AI service
process.env.GEMINI_API_KEY = ''
process.env.ACCESS_TOKEN_MINUTES = '15'
// Tests sign in many times; the rate-limit test file sets its own low value first
process.env.LOGIN_MAX_PER_WINDOW = process.env.LOGIN_MAX_PER_WINDOW || '1000'

const database = require('../src/db/database')
const { migrate } = require('../src/db/migrate')
const { createApp } = require('../src/app')

database.open()
migrate()

const authService = require('../src/services/authService')
const { nextId } = require('../src/utils/ids')
const { now } = require('../src/utils/dates')

const PASSWORD = 'Correct-horse-42'

function createUser(username, role, { active = true } = {}) {
  const id = nextId('users')
  database.insert('users', {
    id, username, full_name: username, role, title: role, password_hash: authService.hashPassword(PASSWORD),
    is_active: active ? 1 : 0, must_change_password: 0, created_at: now(), updated_at: now(),
  })
  return id
}

async function start() {
  const app = createApp()
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)) })
  const base = `http://127.0.0.1:${server.address().port}/api`

  async function call(method, url, { token, body, cookie } = {}) {
    const headers = {}
    if (token) headers.Authorization = `Bearer ${token}`
    if (cookie) headers.Cookie = cookie
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const response = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    const text = await response.text()
    let json = null
    try { json = JSON.parse(text) } catch { json = text }
    return { status: response.status, body: json, cookie: (response.headers.get('set-cookie') || '').split(';')[0] }
  }

  async function login(username, password = PASSWORD) {
    const result = await call('POST', '/auth/login', { body: { username, password } })
    return { ...result, token: result.body && result.body.accessToken }
  }

  return { server, call, login, close: () => new Promise((r) => server.close(r)) }
}

const auditCount = (action, extra = '') => database.one(`SELECT COUNT(*) AS n FROM audit_log WHERE action = ? ${extra}`, action).n

module.exports = { database, createUser, start, PASSWORD, auditCount, dataDir }
