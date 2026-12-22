// v2.7: the clinic doctor's review. AI consent gate, lab results with
// fixed units, history at sign-up, old note keys, ICD-11 codes, queue
// status by QR, news topics, sources/versions, full record export audit.
const { createUser, start, auditCount } = require('./helpers')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const database = require('../src/db/database')
const { dayKey } = require('../src/utils/dates')

let api, doctor, nurse, reception, admin, patientToken, patientId, ownId

before(async () => {
  createUser('doc-7', 'doctor')
  createUser('nurse-7', 'nurse')
  createUser('desk-7', 'receptionist')
  createUser('admin-7', 'admin')
  api = await start()
  doctor = (await api.login('doc-7')).token
  nurse = (await api.login('nurse-7')).token
  reception = (await api.login('desk-7')).token
  admin = (await api.login('admin-7')).token
  patientId = (await api.call('POST', '/patients', { token: reception, body: { fullName: 'Lab Patient', phone: '+20 10 7777 0001', dateOfBirth: '1990-01-01' } })).body.id
  await api.call('PUT', '/settings/hours', { token: admin, body: { start: '00:00', end: '23:40', eveningEnd: '23:40', slotMin: 20, closedDays: [] } })
})
after(() => api.close())

test('history given at sign-up is saved as an intake; a new patient has no medications', async () => {
  const r = await api.call('POST', '/auth/register-patient', { body: { fullName: 'Nour Adel', phone: '010 7777 0002', password: 'Patient-pass-7', consent: true,
    history: { allergies: ['Penicillin'], medicines: ['Cetirizine'], history: ['Asthma'], newInfo: 'Snoring' } } })
  assert.equal(r.status, 201)
  patientToken = (await api.login('01077770002', 'Patient-pass-7')).token
  const overview = (await api.call('GET', '/me/overview', { token: patientToken })).body.patients[0]
  ownId = overview.patient.id
  assert.equal(overview.intake.answers.source, 'Sign-up')
  assert.deepEqual(overview.medications, [], 'nothing is copied into the record until the doctor confirms')
  const record = (await api.call('GET', `/patients/${patientId}/record`, { token: doctor })).body
  assert.deepEqual(record.medications, [], 'a new patient starts with no medications')
})

test('AI decision support needs the doctor consent first; consent can be withdrawn', async () => {
  const before = (await api.call('GET', '/ai/consent', { token: doctor })).body
  assert.equal(before.accepted, false)
  assert.ok(before.text.security.length >= 4, 'the security measures are listed')
  assert.equal((await api.call('POST', '/ai/consent', { token: doctor })).status, 200)
  assert.equal((await api.call('GET', '/ai/consent', { token: doctor })).body.accepted, true)
  assert.equal(auditCount('AI_CONSENT'), 1)
  await api.call('DELETE', '/ai/consent', { token: doctor })
  assert.equal((await api.call('GET', '/ai/consent', { token: doctor })).body.accepted, false)
  assert.equal(auditCount('AI_CONSENT_WITHDRAWN'), 1)
})

test('lab results: fixed unit from the catalog, date required and not in the future', async () => {
  const tests = (await api.call('GET', '/reference/lab-tests', { token: nurse })).body
  const hb = tests.find((t) => t.code === 'HB')
  assert.equal(hb.unit, 'g/dL')
  const ok = await api.call('POST', '/labs', { token: nurse, body: { patientId, testCode: 'HB', value: 13.2, unit: 'mg/L', takenAt: '2026-11-30' } })
  assert.equal(ok.status, 201)
  assert.equal(ok.body.unit, 'g/dL', 'the unit sent by the client is ignored')
  const future = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  assert.equal((await api.call('POST', '/labs', { token: nurse, body: { patientId, testCode: 'HB', value: 12, takenAt: future } })).status, 400)
  assert.equal((await api.call('POST', '/labs', { token: nurse, body: { patientId, testCode: 'NOPE', value: 1, takenAt: '2026-11-30' } })).status, 400)
  assert.equal((await api.call('POST', '/labs', { token: reception, body: { patientId, testCode: 'HB', value: 12, takenAt: '2026-11-30' } })).status, 403, 'reception cannot add labs')
  const list = (await api.call('GET', `/patients/${patientId}/labs`, { token: doctor })).body
  assert.equal(list.length, 1)
  assert.ok(list[0].enteredByName, 'shows who entered it')
  const record = (await api.call('GET', `/patients/${patientId}/record`, { token: doctor })).body
  assert.equal(record.labs.length, 1)
})

test('visit note: old keys map to the new organ sections, diagnosis before plan', async () => {
  const visit = (await api.call('POST', '/visits', { token: doctor, body: { patientId } })).body
  const saved = (await api.call('PATCH', `/visits/${visit.id}`, { token: doctor, body: { note: { 'Nose, throat': 'Septal deviation to the left', Assessment: 'Deviated nasal septum (CA0D)' } } })).body
  assert.equal(saved.note['Nose exam'], 'Septal deviation to the left')
  assert.equal(saved.note.Diagnosis, 'Deviated nasal septum (CA0D)')
  assert.equal(saved.note['Nose, throat'], undefined)
  const sheet = (await api.call('GET', '/reference/sheet', { token: doctor })).body.sections.map((s) => s.id)
  assert.ok(sheet.indexOf('diagnosis') < sheet.indexOf('plan'), 'diagnosis comes before treatment')
  assert.equal(sheet.indexOf('diagnosis'), sheet.indexOf('complaint') + 1, 'diagnosis sits with the complaint and history')
})

test('diagnosis list uses ICD-11 codes', async () => {
  const { diagnoses } = (await api.call('GET', '/reference/lists', { token: doctor })).body
  const bppv = diagnoses.find((d) => d.name === 'Benign paroxysmal positional vertigo')
  assert.equal(bppv.code, 'AB31.2')
  assert.ok(diagnoses.every((d) => /^[0-9A-Z][A-Z][0-9][0-9A-Z](\.[0-9A-Z]{1,2})?$/.test(d.code)), 'every code has the ICD-11 shape')
})

test('queue status by QR: numbers only, signature checked', async () => {
  const at = (h) => `${dayKey()}T${String(h).padStart(2, '0')}:00:00.000Z`
  const ids = []
  for (const [i, name] of ['Amal Queue', 'Badr Queue', 'Camil Queue'].entries()) {
    const pid = (await api.call('POST', '/patients', { token: reception, body: { fullName: name, phone: `+20 10 7777 01${i}0`, dateOfBirth: '1985-01-01' } })).body.id
    const appt = await api.call('POST', '/appointments', { token: reception, body: { patientId: pid, startsAt: at(1 + i) } })
    assert.equal(appt.status, 201, JSON.stringify(appt.body))
    ids.push(appt.body.id)
  }
  await api.call('PATCH', `/appointments/${ids[0]}`, { token: reception, body: { status: 'In visit' } })
  const qc = await api.call('GET', `/appointments/${ids[2]}/queue-code`, { token: reception })
  assert.equal(qc.status, 200, JSON.stringify(qc.body))
  const { code } = qc.body
  const q = await api.call('GET', `/public/queue/${code}`)
  assert.equal(q.status, 200)
  assert.equal(q.body.nowServing, 1)
  assert.ok(q.body.number >= 3)
  assert.ok(q.body.waitMin > 0)
  assert.equal(JSON.stringify(q.body).includes('Amal'), false, 'no other patient names')
  assert.equal((await api.call('GET', `/public/queue/${ids[2]}.${'0'.repeat(20)}`)).status, 404, 'a forged code is refused')
})

test('news topics are saved per doctor; sources list shows versions', async () => {
  const t = (await api.call('GET', '/news/topics', { token: doctor })).body
  assert.ok(t.topics.length >= 5)
  assert.deepEqual((await api.call('PUT', '/news/topics', { token: doctor, body: { topics: ['rhinology', 'sleep'] } })).body.topics, ['rhinology', 'sleep'])
  assert.deepEqual((await api.call('GET', '/news/topics', { token: doctor })).body.chosen, ['rhinology', 'sleep'])
  assert.equal((await api.call('PUT', '/news/topics', { token: doctor, body: { topics: ['astrology'] } })).status, 400)
  const sources = (await api.call('GET', '/reference/sources', { token: doctor })).body
  assert.equal(sources.find((s) => s.id === 'icd').version, '2025-01 release')
  assert.ok(sources.every((s) => s.version && s.checked))
})

test('full record export is audited', async () => {
  assert.equal((await api.call('POST', `/patients/${patientId}/record-export`, { token: doctor, body: { scope: 'full', referralId: 'REF-1' } })).status, 200)
  assert.equal(auditCount('RECORD_EXPORT'), 1)
})

// ---------- Pharmacy works like a real pharmacy ----------
test('pharmacy order: doctor sends, pharmacist prepares, substitutes same generic only, patient told, live feed bumps', async () => {
  const pharmId = createUser('pharm-7', 'pharmacist')
  database.update('users', pharmId, { title: 'Delta Pharmacy' })
  const pharm = (await api.login('pharm-7')).token
  const rx = (await api.call('POST', '/prescriptions', { token: doctor, body: { patientId: ownId, items: [
    { drug: 'Cetirizine 10 mg tablets', dose: '1 tablet', frequency: 'At night', duration: '7 days' },
    { drug: 'Mometasone nasal spray 50 mcg', dose: '2 sprays', route: 'Nasal' },
  ] } })).body
  assert.equal(rx.items[0].info.form, 'tablet')
  assert.equal(rx.items[1].info.form, 'spray')
  assert.equal(rx.items[0].info.strength, '10 mg')

  await api.call('POST', `/patients/${ownId}/allergies`, { token: doctor, body: { substance: 'Penicillin', type: 'Drug' } })
  const sync0 = (await api.call('GET', '/sync?since=0', { token: patientToken })).body.version
  const pharmacies = (await api.call('GET', '/pharmacies', { token: doctor })).body
  const sent = await api.call('POST', `/prescriptions/${rx.id}/pharmacy-order`, { token: doctor, body: { pharmacyId: pharmId, fulfilment: 'Pickup' } })
  assert.equal(sent.status, 201, JSON.stringify(sent.body))
  assert.ok(pharmacies.some((p) => p.id === pharmId))
  assert.equal((await api.call('POST', `/prescriptions/${rx.id}/pharmacy-order`, { token: doctor, body: { pharmacyId: pharmId } })).status, 409, 'one open order at a time')
  const feed = (await api.call('GET', `/sync?since=${sync0}`, { token: patientToken })).body
  assert.ok(feed.changes.some((c) => c.topic === 'prescriptions'), 'other screens learn that something changed')

  const id = sent.body.id
  const orders = (await api.call('GET', '/pharmacy/orders?status=active', { token: pharm })).body
  const order = orders.find((o) => o.id === id)
  assert.equal(order.items.length, 2)
  assert.deepEqual(order.prescription.allergies, ['Penicillin'], 'the pharmacist sees the allergies')
  // Cannot be ready before every medicine is checked
  await api.call('PATCH', `/pharmacy/orders/${id}`, { token: pharm, body: { status: 'Preparing' } })
  assert.equal((await api.call('PATCH', `/pharmacy/orders/${id}`, { token: pharm, body: { status: 'Ready' } })).status, 400)
  // A different medicine is refused, a brand of the same generic is accepted
  assert.equal((await api.call('PATCH', `/pharmacy/orders/${id}`, { token: pharm, body: { items: [{ position: 1, status: 'Substituted', substitute: 'Ibuprofen 400 mg tablets' }] } })).status, 400)
  const sub = await api.call('PATCH', `/pharmacy/orders/${id}`, { token: pharm, body: { items: [
    { position: 1, status: 'Substituted', substitute: 'Zyrtec 10', price: 45, quantity: 1 },
    { position: 2, status: 'Available', price: 120.5, quantity: 1 },
  ] } })
  assert.equal(sub.status, 200, JSON.stringify(sub.body))
  assert.equal(sub.body.total, 165.5)
  const ready = (await api.call('PATCH', `/pharmacy/orders/${id}`, { token: pharm, body: { status: 'Ready' } })).body
  assert.equal(ready.status, 'Ready')
  const mine = (await api.call('GET', `/me/prescriptions/${rx.id}/pharmacy-order`, { token: patientToken })).body.order
  assert.equal(mine.status, 'Ready')
  assert.ok(mine.timeline.length >= 3)
  assert.equal((await api.call('POST', `/me/pharmacy-orders/${id}/cancel`, { token: patientToken, body: {} })).status, 400, 'too late to cancel once ready')
  const done = (await api.call('PATCH', `/pharmacy/orders/${id}`, { token: pharm, body: { status: 'Dispensed' } })).body
  assert.equal(done.status, 'Dispensed')
  const after = (await api.call('GET', `/prescriptions/${rx.id}`, { token: doctor })).body
  assert.equal(after.dispensedPharmacy, 'Delta Pharmacy')
  assert.equal(after.pharmacyOrder.status, 'Dispensed')
  // Another pharmacy cannot touch this order
  const otherId = createUser('pharm-8', 'pharmacist')
  const other = (await api.login('pharm-8')).token
  assert.ok(otherId)
  assert.equal((await api.call('PATCH', `/pharmacy/orders/${id}`, { token: other, body: { status: 'Dispensed' } })).status, 403)
  assert.ok(auditCount('PHARMACY_ORDER_UPDATE') >= 4)
})

test('drug photo: the pharmacy uploads one, everyone sees it next to the name', async () => {
  createUser('pharm-9', 'pharmacist')
  const pharm = (await api.login('pharm-9')).token
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  const info = (await api.call('POST', '/pharmacy/drug-photos', { token: pharm, body: { drug: 'Loratadine 10 mg tablets', image: png } })).body
  assert.ok(info.photoUrl)
  const img = await fetch(`http://127.0.0.1:${api.server.address().port}${info.photoUrl}`)
  assert.equal(img.headers.get('content-type'), 'image/png')
  const seen = (await api.call('GET', '/drugs/info?names=Loratadine 10 mg tablets|Unknownium', { token: doctor })).body
  assert.equal(seen[0].photoUrl, info.photoUrl)
  assert.equal(seen[1].inCatalog, false)
  assert.equal((await api.call('POST', '/pharmacy/drug-photos', { token: doctor, body: { drug: 'x', image: png } })).status, 403)
})

test('pharmacy profile: the pharmacy edits its own details; doctors and patients see them; no delivery means pickup only', async () => {
  const id = createUser('pharm-10', 'pharmacist')
  const token = (await api.login('pharm-10')).token
  const saved = await api.call('PUT', '/pharmacy/profile', { token, body: { name: 'Cairo Care Pharmacy', pharmacist: 'Dr. Salma Nabil', phone: '+20 2 3333 4444', address: '5 Nile St', area: 'Dokki', hours: '9 am - 2 am', delivery: false } })
  assert.equal(saved.status, 200, JSON.stringify(saved.body))
  assert.equal(saved.body.username, 'pharm-10')
  const list = (await api.call('GET', '/pharmacies', { token: doctor })).body
  const p = list.find((x) => x.id === id)
  assert.equal(p.name, 'Cairo Care Pharmacy')
  assert.equal(p.delivery, false)
  assert.equal((await api.call('PUT', '/pharmacy/profile', { token: doctor, body: { name: 'x', pharmacist: 'y' } })).status, 403)
  const rx = (await api.call('POST', '/prescriptions', { token: doctor, body: { patientId, items: [{ drug: 'Loratadine 10 mg tablets', dose: '1 tablet' }] } })).body
  assert.equal((await api.call('POST', `/prescriptions/${rx.id}/pharmacy-order`, { token: doctor, body: { pharmacyId: id, fulfilment: 'Delivery', address: 'Home' } })).status, 400)
  assert.equal((await api.call('POST', `/prescriptions/${rx.id}/pharmacy-order`, { token: doctor, body: { pharmacyId: id, fulfilment: 'Pickup' } })).status, 201)
})

test('drug search: "used before" only for medicines THIS patient had; a new patient sees none', async () => {
  const fresh = (await api.call('POST', '/patients', { token: reception, body: { fullName: 'Brand New', phone: '+20 10 7777 0099', dateOfBirth: '1995-05-05' } })).body.id
  // Another patient took Amoxicillin, so the clinic has used it before
  await api.call('POST', `/patients/${patientId}/medications`, { token: doctor, body: { name: 'Amoxicillin 500 mg capsules', status: 'Continue' } })
  const search = async (pid) => (await api.call('GET', `/drugs/search?q=amox&external=false&patientId=${pid}`, { token: doctor })).body.results
  const forNew = await search(fresh)
  assert.ok(forNew.length > 0)
  assert.ok(forNew.every((d) => d.source !== 'Patient used before' && d.source !== 'Used before'), 'a new patient has no history')
  const forOld = await search(patientId)
  assert.equal(forOld[0].source, 'Patient used before')
  assert.equal(forOld[0].name, 'Amoxicillin 500 mg capsules')
})
