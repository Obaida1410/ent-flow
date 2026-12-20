// Platform rules added in Phase 2 (Member 1): roles, clinic settings and validation.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createUser, start } = require('./helpers')

let api
let admin
let doctor
let reception
before(async () => {
  createUser('pl-admin', 'admin')
  createUser('pl-doc', 'doctor')
  createUser('pl-desk', 'receptionist')
  api = await start()
  admin = (await api.login('pl-admin')).token
  doctor = (await api.login('pl-doc')).token
  reception = (await api.login('pl-desk')).token
})
after(() => api.close())

test('roles: the pharmacist role exists and only reaches the pharmacy permissions', async () => {
  const roles = await api.call('GET', '/admin/roles', { token: admin })
  assert.equal(roles.status, 200)
  const pharmacist = roles.body.find((r) => r.role === 'pharmacist')
  assert.ok(pharmacist, 'pharmacist role is listed')
  assert.ok(pharmacist.permissions.includes('rx:dispense'))
  assert.ok(!pharmacist.permissions.includes('patients:read'), 'a pharmacist cannot open patient files')
})

test('roles: reception registers patients, the doctor only reads them', async () => {
  const made = await api.call('POST', '/patients', { token: reception, body: { fullName: 'Desk Made' } })
  assert.equal(made.status, 201)
  assert.equal((await api.call('POST', '/patients', { token: doctor, body: { fullName: 'Doctor Made' } })).status, 403)
  assert.equal((await api.call('GET', `/patients/${made.body.id}`, { token: doctor })).status, 200)
})

test('clinic settings: everyone reads the hours, only the admin changes them, and bad values are refused', async () => {
  const read = await api.call('GET', '/settings/clinic', { token: reception })
  assert.equal(read.status, 200)
  assert.equal(read.body.hours.start, '09:00')
  assert.equal(read.body.supplier, undefined, 'only the admin sees the supplier')

  const hours = { start: '10:00', end: '16:00', slotMin: 15, closedDays: [5, 6] }
  assert.equal((await api.call('PUT', '/settings/hours', { token: reception, body: hours })).status, 403)
  const saved = await api.call('PUT', '/settings/hours', { token: admin, body: hours })
  assert.equal(saved.status, 200)
  assert.equal((await api.call('GET', '/settings/clinic', { token: doctor })).body.hours.slotMin, 15)

  assert.equal((await api.call('PUT', '/settings/hours', { token: admin, body: { ...hours, end: '09:00' } })).status, 400, 'closing before opening')
  assert.equal((await api.call('PUT', '/settings/hours', { token: admin, body: { ...hours, slotMin: 7 } })).status, 400, 'slot length')
  assert.equal((await api.call('PUT', '/settings/hours', { token: admin, body: { ...hours, closedDays: [0, 1, 2, 3, 4, 5, 6] } })).status, 400, 'never open')
})
