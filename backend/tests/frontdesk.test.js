// Front desk rules (Member 2): appointments, the audit trail of a
// booking and audiograms with untested frequencies.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createUser, start, auditCount } = require('./helpers')

let api
let doctor
let reception
let nurse
let patientId
let otherId
before(async () => {
  createUser('fd-doc', 'doctor')
  createUser('fd-desk', 'receptionist')
  createUser('fd-nurse', 'nurse')
  api = await start()
  doctor = (await api.login('fd-doc')).token
  reception = (await api.login('fd-desk')).token
  nurse = (await api.login('fd-nurse')).token
  patientId = (await api.call('POST', '/patients', { token: reception, body: { fullName: 'Queue Patient' } })).body.id
  otherId = (await api.call('POST', '/patients', { token: reception, body: { fullName: 'Second Patient' } })).body.id
})
after(() => api.close())

test('creating an appointment writes APPOINTMENT_CREATE', async () => {
  const before = auditCount('APPOINTMENT_CREATE')
  const startsAt = new Date(Date.now() + 86400000).toISOString()
  const result = await api.call('POST', '/appointments', { token: reception, body: { patientId, startsAt } })
  assert.equal(result.status, 201)
  assert.equal(auditCount('APPOINTMENT_CREATE'), before + 1)
})

test('appointments: double booking the same doctor is refused', async () => {
  const doctors = (await api.call('GET', '/doctors', { token: doctor })).body
  const startsAt = new Date(Date.now() + 2 * 86400000).toISOString()
  // v2.6: only reception books; the doctor gets 403
  assert.equal((await api.call('POST', '/appointments', { token: doctor, body: { patientId, doctorId: doctors[0].id, startsAt } })).status, 403)
  const first = await api.call('POST', '/appointments', { token: reception, body: { patientId, doctorId: doctors[0].id, startsAt } })
  assert.equal(first.status, 201)
  const second = await api.call('POST', '/appointments', { token: reception, body: { patientId: otherId, doctorId: doctors[0].id, startsAt } })
  assert.equal(second.status, 409)
})

test('audiogram: untested frequencies may stay empty, out-of-range values are refused', async () => {
  const partial = await api.call('POST', '/audiograms', { token: nurse, body: { patientId, right: [20, 25, null, 40, null, null], left: [15, null, null, null, null, null] } })
  assert.equal(partial.status, 201)
  assert.equal(partial.body.right[2], null)
  const empty = await api.call('POST', '/audiograms', { token: nurse, body: { patientId, right: [], left: [] } })
  assert.equal(empty.status, 400)
  const outOfRange = await api.call('POST', '/audiograms', { token: nurse, body: { patientId, right: [200], left: [] } })
  assert.equal(outOfRange.status, 400)
})
