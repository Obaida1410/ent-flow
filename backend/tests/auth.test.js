// Authentication and authorization scenarios required by the
// specification (section 13.D), run against the real HTTP API.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const jwt = require('jsonwebtoken')
const { createUser, start, PASSWORD, database } = require('./helpers')
const config = require('../src/config')

let api
before(async () => {
  createUser('doctor1', 'doctor')
  createUser('reception1', 'receptionist')
  createUser('admin1', 'admin')
  createUser('sleeping', 'nurse', { active: false })
  api = await start()
})
after(() => api.close())

test('1. correct username and password: login succeeds and no hash is returned', async () => {
  const result = await api.login('doctor1')
  assert.equal(result.status, 200)
  assert.ok(result.body.accessToken)
  assert.equal(result.body.user.role, 'doctor')
  assert.ok(!JSON.stringify(result.body).includes('$2'), 'password hash must not be in the response')
  assert.match(result.cookie, /^entflow_refresh=/)
})

test('2. incorrect password: login rejected with a generic message', async () => {
  const result = await api.login('doctor1', 'wrong-password-1')
  assert.equal(result.status, 401)
  assert.equal(result.body.error, 'Incorrect username or password')
})

test('3. unregistered username: same generic rejection (no account discovery)', async () => {
  const result = await api.login('nobody-here', PASSWORD)
  assert.equal(result.status, 401)
  assert.equal(result.body.error, 'Incorrect username or password')
})

test('4. inactive account: access denied', async () => {
  const result = await api.login('sleeping')
  assert.equal(result.status, 403)
  assert.match(result.body.error, /deactivated/)
})

test('5. unauthorized role: receptionist cannot open clinical history or admin endpoints', async () => {
  const { token } = await api.login('reception1')
  assert.equal((await api.call('GET', '/admin/users', { token })).status, 403)
  assert.equal((await api.call('GET', '/admin/audit', { token })).status, 403)
  const patient = await api.call('POST', '/patients', { token, body: { fullName: 'Test Patient', sex: 'Male' } })
  assert.equal(patient.status, 201)
  assert.equal((await api.call('GET', `/patients/${patient.body.id}/history`, { token })).status, 403)
  const doctorToken = (await api.login('doctor1')).token
  assert.equal((await api.call('GET', '/admin/users', { token: doctorToken })).status, 403)
})

test('6. expired session: an expired access token is refused', async () => {
  const { token } = await api.login('doctor1')
  const payload = jwt.decode(token)
  const expired = jwt.sign({ sub: payload.sub, role: payload.role, sid: payload.sid, exp: Math.floor(Date.now() / 1000) - 10 }, config.auth.jwtSecret, { issuer: 'ent-flow' })
  const result = await api.call('GET', '/auth/me', { token: expired })
  assert.equal(result.status, 401)
  assert.match(result.body.error, /expired/i)
})

test('6b. an expired refresh session cannot be renewed', async () => {
  const login = await api.login('doctor1')
  database.run("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = ?", jwt.decode(login.token).sid)
  const refresh = await api.call('POST', '/auth/refresh', { cookie: login.cookie })
  assert.equal(refresh.status, 401)
  assert.equal((await api.call('GET', '/auth/me', { token: login.token })).status, 401)
})

test('7. logout invalidates the session (access token and refresh cookie)', async () => {
  const login = await api.login('doctor1')
  assert.equal((await api.call('GET', '/auth/me', { token: login.token })).status, 200)
  assert.equal((await api.call('POST', '/auth/logout', { token: login.token, cookie: login.cookie })).status, 200)
  assert.equal((await api.call('GET', '/auth/me', { token: login.token })).status, 401)
  assert.equal((await api.call('POST', '/auth/refresh', { cookie: login.cookie })).status, 401)
})

test('8. direct access to protected endpoints without a token is refused', async () => {
  for (const url of ['/patients', '/admin/users', '/admin/audit', '/queue', '/me/overview', '/dashboard/doctor']) {
    const result = await api.call('GET', url)
    assert.equal(result.status, 401, url)
  }
})

test('refresh rotates the refresh token (the old one stops working)', async () => {
  const login = await api.login('doctor1')
  const first = await api.call('POST', '/auth/refresh', { cookie: login.cookie })
  assert.equal(first.status, 200)
  assert.notEqual(first.cookie, login.cookie)
  assert.equal((await api.call('POST', '/auth/refresh', { cookie: login.cookie })).status, 401)
  assert.equal((await api.call('POST', '/auth/refresh', { cookie: first.cookie })).status, 200)
})

test('passwords are stored as bcrypt hashes, never plain text', () => {
  const rows = database.all('SELECT password_hash FROM users')
  for (const row of rows) {
    assert.match(row.password_hash, /^\$2[aby]\$\d{2}\$/)
    assert.ok(!row.password_hash.includes(PASSWORD))
  }
})

test('account locks after 5 wrong passwords', async () => {
  createUser('lockme', 'doctor')
  for (let i = 0; i < 5; i++) await api.login('lockme', 'bad-password-9')
  const locked = await api.login('lockme')
  assert.equal(locked.status, 423)
})

test('administrator cannot change their own role or deactivate themselves', async () => {
  const login = await api.login('admin1')
  const me = login.body.user
  const role = await api.call('PATCH', `/admin/users/${me.id}`, { token: login.token, body: { role: 'doctor' } })
  assert.equal(role.status, 403)
  const off = await api.call('PATCH', `/admin/users/${me.id}`, { token: login.token, body: { isActive: false } })
  assert.equal(off.status, 403)
})

test('a non-admin cannot give themselves admin rights', async () => {
  const login = await api.login('doctor1')
  const result = await api.call('PATCH', `/admin/users/${login.body.user.id}`, { token: login.token, body: { role: 'admin' } })
  assert.equal(result.status, 403)
  assert.equal(database.one('SELECT role FROM users WHERE username = ?', 'doctor1').role, 'doctor')
})
