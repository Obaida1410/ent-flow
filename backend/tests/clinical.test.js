// Consultation rules (Member 3): the visit sheet, prescription safety
// checks, decision support (rules + live), the template summary and
// browser transcripts.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { createUser, start } = require('./helpers')

let api
let doctor
let patientId
let childId
let reception
before(async () => {
  createUser('drx', 'doctor')
  createUser('recx', 'receptionist')
  api = await start()
  doctor = (await api.login('drx')).token
  reception = (await api.login('recx')).token
  // v2.6: reception registers patients; the doctor only reads them
  patientId = (await api.call('POST', '/patients', { token: reception, body: { fullName: 'Adult Patient', dateOfBirth: '1990-01-01' } })).body.id
  await api.call('POST', `/patients/${patientId}/allergies`, { token: doctor, body: { type: 'Drug', substance: 'Penicillin', reaction: 'Rash' } })
  childId = (await api.call('POST', '/patients', { token: reception, body: { fullName: 'Small Child', dateOfBirth: new Date(Date.now() - 6 * 31557600000).toISOString().slice(0, 10), isChild: true, guardianName: 'Parent Person', guardianPhone: '+20 10 0000 0000' } })).body.id
})
after(() => api.close())

test('sheet: right/left fields keep both sides', async () => {
  const visit = (await api.call('POST', '/visits', { token: doctor, body: { patientId } })).body
  const saved = await api.call('PATCH', `/visits/${visit.id}`, { token: doctor, body: { sheet: { rinne: { right: 'Negative (BC > AC)', left: 'Positive (AC > BC)' }, weber: 'Lateralised to right' } } })
  assert.equal(saved.status, 200)
  assert.deepEqual(saved.body.sheet.rinne, { right: 'Negative (BC > AC)', left: 'Positive (AC > BC)' })
})

test('prescription: penicillin allergy blocks amoxicillin and warns for cephalosporins', async () => {
  const check = await api.call('POST', '/prescriptions/check', { token: doctor, body: { patientId, items: [{ drug: 'Amoxicillin 500 mg capsules', dose: '1 capsule' }, { drug: 'Cefuroxime 500 mg tablets', dose: '1 tablet' }] } })
  assert.ok(check.body.blocking.some((b) => /allergic to Penicillin/.test(b)))
  assert.ok(check.body.warnings.some((w) => /cross-reactivity/.test(w)))
  const save = await api.call('POST', '/prescriptions', { token: doctor, body: { patientId, items: [{ drug: 'Amoxicillin 500 mg capsules', dose: '1 capsule' }] } })
  assert.equal(save.status, 400)
})

test('prescription: a child needs a weight, and codeine is blocked under 12', async () => {
  const noWeight = await api.call('POST', '/prescriptions/check', { token: doctor, body: { patientId: childId, items: [{ drug: 'Paracetamol suspension 120 mg / 5 ml', dose: '5 ml' }] } })
  assert.ok(noWeight.body.blocking.some((b) => /Weight is required/.test(b)))
  const codeine = await api.call('POST', '/prescriptions/check', { token: doctor, body: { patientId: childId, weightKg: 20, items: [{ drug: 'Codeine / paracetamol tablets', dose: '1 tablet' }] } })
  assert.ok(codeine.body.blocking.some((b) => /codeine must not be given/.test(b)))
})

test('prescription: duplicates block, missing dose blocks, a clean one saves', async () => {
  const dup = await api.call('POST', '/prescriptions/check', { token: doctor, body: { patientId, items: [{ drug: 'Cetirizine 10 mg tablets', dose: '1 tablet' }, { drug: 'Cetirizine 10 mg tablets', dose: '1 tablet' }] } })
  assert.ok(dup.body.blocking.some((b) => /added twice/.test(b)))
  const noDose = await api.call('POST', '/prescriptions/check', { token: doctor, body: { patientId, items: [{ drug: 'Cetirizine 10 mg tablets' }] } })
  assert.ok(noDose.body.blocking.some((b) => /without a dose/.test(b)))
  const ok = await api.call('POST', '/prescriptions', { token: doctor, body: { patientId, items: [{ drug: 'Cetirizine 10 mg tablets', dose: '1 tablet', frequency: 'At night', duration: '1 month' }] } })
  assert.equal(ok.status, 201)
  assert.equal(ok.body.items.length, 1)
})

test('decision support: rules give an allergy alert and a guideline treatment template; accepting fills the plan', async () => {
  const visit = (await api.call('POST', '/visits', { token: doctor, body: { patientId } })).body
  await api.call('PATCH', `/visits/${visit.id}`, { token: doctor, body: { sheet: { diagnosis: ['Allergic rhinitis (CA08.0)'] } } })
  const result = await api.call('POST', `/visits/${visit.id}/suggestions`, { token: doctor })
  assert.equal(result.status, 200)
  assert.ok(result.body.suggestions.some((s) => s.kind === 'alert' && /Penicillin/.test(s.title)))
  const template = result.body.suggestions.find((s) => s.kind === 'treatment')
  assert.ok(template)
  assert.equal(result.body.ai.enabled, false)
  const accepted = await api.call('POST', `/suggestions/${template.id}/decision`, { token: doctor, body: { decision: 'Accepted' } })
  assert.equal(accepted.body.status, 'Accepted')
  const plans = await api.call('GET', `/visits/${visit.id}/plans`, { token: doctor })
  assert.deepEqual(plans.body.map((p) => p.line), [1], 'one plan only (v2.6)')
})

test('summary without AI is a labelled template draft that the doctor approves', async () => {
  const visit = (await api.call('POST', '/visits', { token: doctor, body: { patientId } })).body
  const summary = await api.call('POST', '/summaries', { token: doctor, body: { kind: 'visit', patientId, visitId: visit.id } })
  assert.equal(summary.status, 201)
  assert.equal(summary.body.status, 'Draft')
  assert.match(summary.body.source, /Template/)
  const approved = await api.call('POST', `/summaries/${summary.body.id}/approve`, { token: doctor })
  assert.equal(approved.body.status, 'Approved')
  assert.equal((await api.call('PATCH', `/summaries/${summary.body.id}`, { token: doctor, body: { content: 'x' } })).status, 400)
})

test('browser transcript is saved as a draft, then edited and reviewed (raw text kept)', async () => {
  const visit = (await api.call('POST', '/visits', { token: doctor, body: { patientId } })).body
  const saved = await api.call('POST', '/transcriptions', { token: doctor, body: { text: 'الوجع في الودن اليمين من 3 أيام', visitId: visit.id, patientId, language: 'ar', durationS: 12 } })
  assert.equal(saved.status, 201)
  assert.equal(saved.body.status, 'Draft')
  const edited = await api.call('PATCH', `/transcriptions/${saved.body.id}`, { token: doctor, body: { text: 'Right ear pain for 3 days', status: 'Reviewed' } })
  assert.equal(edited.body.status, 'Reviewed')
  assert.equal(edited.body.rawText, 'الوجع في الودن اليمين من 3 أيام')
  assert.equal((await api.call('POST', '/transcriptions', { token: doctor, body: { text: '' } })).status, 400)
})

test('live decision support works with partial notes and saves nothing', async () => {
  const visit = (await api.call('POST', '/visits', { token: doctor, body: { patientId } })).body
  const live = await api.call('POST', `/visits/${visit.id}/suggestions/live`, { token: doctor, body: { sheet: { hpi: 'Right ear pain and itching with discharge after swimming' } } })
  assert.equal(live.status, 200)
  assert.ok(live.body.suggestions.some((s) => s.kind === 'diagnosis' && /otitis externa/i.test(s.title)))
  assert.ok(live.body.suggestions.some((s) => s.kind === 'treatment'))
  assert.ok(live.body.basedOn.includes('history'))
  const saved = await api.call('GET', `/visits/${visit.id}`, { token: doctor })
  assert.equal(saved.body.suggestions.length, 0, 'live checks are not stored')
})
