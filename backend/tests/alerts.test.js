// Persistent alerts (Member 5): what a user has seen or dismissed is kept
// on the server, so the bell looks the same after a reload or on another device.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createUser, start } = require('./helpers')

let api
let doctor
let nurse
before(async () => {
  createUser('al-doc', 'doctor')
  createUser('al-nurse', 'nurse')
  api = await start()
  doctor = (await api.login('al-doc')).token
  nurse = (await api.login('al-nurse')).token
})
after(() => api.close())

test('alert states are saved per user and survive a new sign-in', async () => {
  assert.deepEqual((await api.call('GET', '/alerts/state', { token: doctor })).body, { seen: [], dismissed: [] })
  const saved = await api.call('POST', '/alerts/state', { token: doctor, body: { state: 'seen', ids: ['followup-1', 'stock-2'] } })
  assert.equal(saved.status, 200)
  assert.equal(saved.body.saved, 2)
  await api.call('POST', '/alerts/state', { token: doctor, body: { state: 'dismissed', ids: ['stock-2'] } })

  const again = (await api.login('al-doc')).token
  const state = (await api.call('GET', '/alerts/state', { token: again })).body
  assert.deepEqual(state.seen, ['followup-1'])
  assert.deepEqual(state.dismissed, ['stock-2'])
  assert.deepEqual((await api.call('GET', '/alerts/state', { token: nurse })).body.seen, [], 'another user has their own state')
})

test('a dismissed alert never comes back as only "seen", and bad input is refused', async () => {
  await api.call('POST', '/alerts/state', { token: doctor, body: { state: 'seen', ids: ['stock-2'] } })
  assert.ok((await api.call('GET', '/alerts/state', { token: doctor })).body.dismissed.includes('stock-2'))
  assert.equal((await api.call('POST', '/alerts/state', { token: doctor, body: { state: 'deleted', ids: ['x'] } })).status, 400)
  assert.equal((await api.call('POST', '/alerts/state', { token: doctor, body: { state: 'seen' } })).status, 400)
  assert.equal((await api.call('GET', '/alerts/state')).status, 401)
})
