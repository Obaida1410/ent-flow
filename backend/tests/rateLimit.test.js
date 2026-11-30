// Brute-force protection: the login endpoint answers 429 after the
// configured number of attempts from one address.
process.env.LOGIN_MAX_PER_WINDOW = '3'
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createUser, start } = require('./helpers')

let api
before(async () => {
  createUser('target', 'doctor')
  api = await start()
})
after(() => api.close())

test('login is rate limited per IP address', async () => {
  const statuses = []
  for (let i = 0; i < 5; i++) statuses.push((await api.login('target', 'guess-' + i + 'abc')).status)
  assert.deepEqual(statuses.slice(0, 3), [401, 401, 401])
  assert.equal(statuses[3], 429)
  assert.equal(statuses[4], 429)
})
