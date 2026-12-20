// Patient booking from the app (Member 4): free times, a request that waits
// for reception, only for the patient's own file, and cancelling.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createUser, start } = require('./helpers')

let api
let patient
let patientId
let otherId
const pad = (n) => String(n).padStart(2, '0')
// Next open clinic day (not Friday) at a given local time
function nextOpen(hour, minute = 0, skip = 1) {
  const d = new Date()
  d.setDate(d.getDate() + skip)
  while (d.getDay() === 5) d.setDate(d.getDate() + 1)
  d.setHours(hour, minute, 0, 0)
  return d
}
before(async () => {
  createUser('bk-doc', 'doctor')
  createUser('bk-desk', 'receptionist')
  api = await start()
  const reception = (await api.login('bk-desk')).token
  otherId = (await api.call('POST', '/patients', { token: reception, body: { fullName: 'Not Mine' } })).body.id
  const register = await api.call('POST', '/auth/register-patient', { body: { fullName: 'App Booker', phone: '+20 10 7777 1234', password: 'Patient-pass-1', consent: true } })
  patient = (await api.login(register.body.username, 'Patient-pass-1')).token
  patientId = (await api.call('GET', '/me/overview', { token: patient })).body.patients[0].patient.id
})
after(() => api.close())

test('booking: the patient sees busy times and books a request for their own file', async () => {
  const day = nextOpen(10)
  const date = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
  assert.equal((await api.call('GET', '/me/slots?date=tomorrow', { token: patient })).status, 400)
  assert.equal((await api.call('GET', `/me/slots?date=${date}`, { token: patient })).status, 200)

  const booked = await api.call('POST', `/me/patients/${patientId}/appointments`, { token: patient, body: { startsAt: day.toISOString(), reason: 'Ear pain' } })
  assert.equal(booked.status, 201)
  assert.equal(booked.body.status, 'Requested', 'waits for reception to confirm')
  assert.equal((await api.call('POST', `/me/patients/${otherId}/appointments`, { token: patient, body: { startsAt: day.toISOString() } })).status, 403)
})

test('booking: past times, closed days and more than two open bookings are refused', async () => {
  const past = new Date(Date.now() - 3600000).toISOString()
  assert.equal((await api.call('POST', `/me/patients/${patientId}/appointments`, { token: patient, body: { startsAt: past } })).status, 400)
  const friday = new Date()
  friday.setDate(friday.getDate() + ((5 - friday.getDay() + 7) % 7 || 7))
  friday.setHours(11, 0, 0, 0)
  assert.equal((await api.call('POST', `/me/patients/${patientId}/appointments`, { token: patient, body: { startsAt: friday.toISOString() } })).status, 400, 'Friday is closed')

  assert.equal((await api.call('POST', `/me/patients/${patientId}/appointments`, { token: patient, body: { startsAt: nextOpen(12, 0, 2).toISOString() } })).status, 201)
  assert.equal((await api.call('POST', `/me/patients/${patientId}/appointments`, { token: patient, body: { startsAt: nextOpen(13, 0, 3).toISOString() } })).status, 400, 'two open bookings at most')
})

test('booking: the patient cancels their own request', async () => {
  const mine = (await api.call('GET', '/me/overview', { token: patient })).body.patients[0].appointments
  assert.ok(mine.length >= 1)
  const cancelled = await api.call('POST', `/me/patients/${patientId}/appointments/${mine[0].id}/cancel`, { token: patient })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.status, 'Cancelled')
})
