// Pharmacy link (Member 3): QR token on each prescription, the public check
// page, FHIR export and dispensing exactly once.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createUser, start, auditCount } = require('./helpers')

let api
let doctor
let reception
let pharmacist
let token
before(async () => {
  createUser('ph-doc', 'doctor')
  createUser('ph-desk', 'receptionist')
  createUser('ph-pharm', 'pharmacist')
  api = await start()
  doctor = (await api.login('ph-doc')).token
  reception = (await api.login('ph-desk')).token
  pharmacist = (await api.login('ph-pharm')).token
  const patientId = (await api.call('POST', '/patients', { token: reception, body: { fullName: 'Rx Patient', dateOfBirth: '1985-05-05' } })).body.id
  const rx = await api.call('POST', '/prescriptions', { token: doctor, body: { patientId, items: [{ drug: 'Cetirizine 10 mg tablets', dose: '1 tablet', frequency: 'At night', duration: '10 days' }] } })
  assert.equal(rx.status, 201)
  token = rx.body.verifyToken
})
after(() => api.close())

test('every new prescription gets a long random verify token for its QR code', () => {
  assert.equal(typeof token, 'string')
  assert.ok(token.length >= 16)
})

test('the public QR page shows the prescription without signing in, and exports FHIR', async () => {
  const view = await api.call('GET', `/public/rx/${token}`)
  assert.equal(view.status, 200)
  assert.ok(JSON.stringify(view.body).includes('Cetirizine'))
  const fhir = await api.call('GET', `/public/rx/${token}/fhir`)
  assert.equal(fhir.status, 200)
  assert.equal(fhir.body.resourceType, 'Bundle')
  assert.equal((await api.call('GET', '/public/rx/not-a-real-token')).status, 404)
})

test('the pharmacist dispenses once; a second dispense is refused; other roles cannot', async () => {
  assert.equal((await api.call('GET', '/pharmacy/inbox', { token: reception })).status, 403)
  assert.equal((await api.call('GET', `/pharmacy/rx/${token}`, { token: pharmacist })).status, 200)
  const before = auditCount('PRESCRIPTION_DISPENSED')
  const done = await api.call('POST', `/pharmacy/rx/${token}/dispense`, { token: pharmacist, body: {} })
  assert.equal(done.status, 200)
  assert.equal(auditCount('PRESCRIPTION_DISPENSED'), before + 1)
  assert.equal((await api.call('POST', `/pharmacy/rx/${token}/dispense`, { token: pharmacist, body: {} })).status, 409)
  assert.equal((await api.call('GET', '/patients', { token: pharmacist })).status, 403, 'a pharmacist cannot list patients')
})
