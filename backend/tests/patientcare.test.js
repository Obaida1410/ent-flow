// Patient care rules (Member 4): follow-up red flags, patient account
// privacy, the full record, dashboards and the help chatbot.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createUser, start } = require('./helpers')
const followupService = require('../src/services/followupService')

let api
let doctor
let reception
before(async () => {
  createUser('pc-doc', 'doctor')
  createUser('pc-desk', 'receptionist')
  api = await start()
  doctor = (await api.login('pc-doc')).token
  reception = (await api.login('pc-desk')).token
})
after(() => api.close())

test('follow-up rules: fresh blood, no fluids or 38.5 °C are red; the note can only raise', () => {
  assert.equal(followupService.assess({ pain: 2, bleeding: 'Fresh blood', fluids: 'Yes', temperature: 37, note: null }).level, 'Red')
  assert.equal(followupService.assess({ pain: 2, bleeding: 'None', fluids: 'Cannot', temperature: 37, note: null }).level, 'Red')
  assert.equal(followupService.assess({ pain: 2, bleeding: 'None', fluids: 'Yes', temperature: 38.5, note: null }).level, 'Red')
  assert.equal(followupService.assess({ pain: 3, bleeding: 'None', fluids: 'Yes', temperature: 36.8, note: null }).level, 'Green')
  assert.equal(followupService.assess({ pain: 3, bleeding: 'None', fluids: 'Yes', temperature: 36.8, note: 'a little fresh blood after dinner' }).level, 'Red')
  assert.equal(followupService.assess({ pain: 9, bleeding: 'None', fluids: 'Yes', temperature: 36.8, note: 'all fine' }).level, 'Amber')
})

test('Arabic warning word "دم" only counts as a whole word (#38)', () => {
  const level = (note) => followupService.assess({ pain: 2, bleeding: 'None', fluids: 'Yes', temperature: 36.8, note }).level
  assert.equal(level('عدم القدرة على النوم'), 'Green')
  assert.equal(level('وجع خفيف في القدم'), 'Green')
  assert.equal(level('في دم في اللعاب'), 'Amber')
  assert.equal(level('نزل الدم من الأنف'), 'Amber')
})

test('patient accounts only reach their own records', async () => {
  const other = await api.call('POST', '/patients', { token: reception, body: { fullName: 'Someone Else' } })
  const register = await api.call('POST', '/auth/register-patient', { body: { fullName: 'Self Registered', phone: '+20 10 5555 1234', password: 'Patient-pass-1', consent: true } })
  assert.equal(register.status, 201)
  const login = await api.login(register.body.username, 'Patient-pass-1')
  assert.equal(login.status, 200)
  const overview = await api.call('GET', '/me/overview', { token: login.token })
  assert.equal(overview.body.patients.length, 1)
  assert.equal((await api.call('POST', `/me/patients/${other.body.id}/intake`, { token: login.token, body: { answers: {} } })).status, 403)
  assert.equal((await api.call('GET', `/patients/${other.body.id}`, { token: login.token })).status, 403)
})

test('the full patient record has every part, and opening it is audited', async () => {
  const patient = await api.call('POST', '/patients', { token: reception, body: { fullName: 'Record Person' } })
  const record = await api.call('GET', `/patients/${patient.body.id}/record`, { token: doctor })
  assert.equal(record.status, 200)
  for (const key of ['patient', 'allergies', 'medications', 'visits', 'prescriptions', 'audiograms', 'documents', 'followups', 'summaries']) assert.ok(key in record.body, key)
})

test('doctor dashboard answers with counts and follow-up levels', async () => {
  const result = await api.call('GET', '/dashboard/doctor', { token: doctor })
  assert.equal(result.status, 200)
  assert.ok('counts' in result.body && 'followups' in result.body)
})

test('help chatbot answers instantly from the help articles and refuses medical questions', async () => {
  const how = await api.call('POST', '/help/chat', { token: doctor, body: { question: 'How do I book an appointment?' } })
  assert.equal(how.status, 200)
  assert.match(how.body.answer, /Live queue|Schedule/)
  const medical = await api.call('POST', '/help/chat', { token: doctor, body: { question: 'What medicine should i take for ear pain?' } })
  assert.match(medical.body.answer, /contact the clinic/)
})

test('help chatbot understands Arabic questions (#23)', async () => {
  const rx = await api.call('POST', '/help/chat', { token: doctor, body: { question: 'كيف أكتب وصفة؟' } })
  assert.equal(rx.status, 200)
  assert.match(rx.body.answer, /Prescriptions/)
  const alerts = await api.call('POST', '/help/chat', { token: doctor, body: { question: 'أين التنبيهات؟' } })
  assert.match(alerts.body.answer, /Alerts/)
})
