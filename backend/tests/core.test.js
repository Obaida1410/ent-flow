// Core rules (Member 1): the medical sheet schema, patient core data,
// unknown API routes and the AI response parser.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createUser, start } = require('./helpers')
const { cleanSheet } = require('../src/reference/sheetSchema')

let api
let doctor
let reception
before(async () => {
  createUser('core-doc', 'doctor')
  createUser('core-desk', 'receptionist')
  api = await start()
  doctor = (await api.login('core-doc')).token
  reception = (await api.login('core-desk')).token
})
after(() => api.close())

test('sheet: unknown fields are dropped and the smoking index is computed', () => {
  const clean = cleanSheet({ habits: ['Cigarette smoker'], cigarettesPerDay: 20, smokingYears: 10, notAField: 'x', complaint: ['Ear pain'] }, 'patient')
  assert.equal(clean.smokingIndex, 200)
  assert.equal(clean.notAField, undefined)
  assert.equal(clean.complaint, undefined, 'visit fields are not stored in the patient part')
})

test('patients: reception creates, the doctor cannot; allergy added and read back', async () => {
  // v2.6: only reception (and the patient) register and edit patient details
  assert.equal((await api.call('POST', '/patients', { token: doctor, body: { fullName: 'Not Allowed' } })).status, 403)
  const created = await api.call('POST', '/patients', { token: reception, body: { fullName: 'Core Patient', dateOfBirth: '1990-01-01' } })
  assert.equal(created.status, 201)
  const allergy = await api.call('POST', `/patients/${created.body.id}/allergies`, { token: doctor, body: { type: 'Drug', substance: 'Penicillin', reaction: 'Rash' } })
  assert.equal(allergy.status, 201)
  const found = await api.call('GET', '/patients?q=Core', { token: doctor })
  assert.ok(found.body.some((p) => p.id === created.body.id))
})

test('an unknown API route answers 404 as JSON', async () => {
  const result = await api.call('GET', '/no-such-route', { token: doctor })
  assert.equal(result.status, 404)
  assert.ok(result.body.error)
})

test('AI answers: JSON is read even with code fences, schemas are converted for Gemini', () => {
  const ai = require('../src/services/aiService')
  assert.deepEqual(ai.parseJson('```json\n{"a": 2}\n```'), { a: 2 })
  assert.deepEqual(ai.parseJson('Here you go: {"b": [1]} thanks'), { b: [1] })
  assert.deepEqual(ai.toGeminiSchema({ type: 'object', additionalProperties: false, properties: { x: { type: 'array', items: { type: 'string' } } } }),
    { type: 'OBJECT', properties: { x: { type: 'ARRAY', items: { type: 'STRING' } } } })
  assert.equal(ai.isEnabled(), false)
})
