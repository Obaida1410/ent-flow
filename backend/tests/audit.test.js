// Audit log checks required by the specification (section 14.E).
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { DatabaseSync } = require('node:sqlite')
// helpers must load first: it points DATA_DIR at a temporary folder
const { createUser, start, auditCount, database, dataDir } = require('./helpers')
const config = require('../src/config')

let api
let doctor
let reception
let admin
before(async () => {
  createUser('doc', 'doctor')
  createUser('desk', 'receptionist')
  createUser('boss', 'admin')
  api = await start()
  doctor = (await api.login('doc')).token
  reception = (await api.login('desk')).token
  admin = (await api.login('boss')).token
})
after(() => api.close())

test('1. creating a patient writes PATIENT_CREATE', async () => {
  const before = auditCount('PATIENT_CREATE')
  const result = await api.call('POST', '/patients', { token: reception, body: { fullName: 'Audit Person', sex: 'Female' } })
  assert.equal(result.status, 201)
  assert.equal(auditCount('PATIENT_CREATE'), before + 1)
  const row = database.one("SELECT * FROM audit_log WHERE action = 'PATIENT_CREATE' ORDER BY id DESC LIMIT 1")
  assert.equal(row.entity_id, result.body.id)
  assert.equal(row.username, 'desk')
  assert.equal(row.user_role, 'receptionist')
  assert.equal(row.result, 'Success')
  assert.ok(row.request_id && row.event_id && row.occurred_at.endsWith('Z'))
})

test('2. updating medical history writes HISTORY_UPDATE without the medical values', async () => {
  const patient = await api.call('POST', '/patients', { token: reception, body: { fullName: 'History Person' } })
  const result = await api.call('PUT', `/patients/${patient.body.id}/history`, { token: doctor, body: { data: { medicalProblems: ['Diabetes mellitus'], familyHistory: ['Hearing loss'] } } })
  assert.equal(result.status, 200)
  const row = database.one("SELECT * FROM audit_log WHERE action = 'HISTORY_UPDATE' AND entity_id = ?", patient.body.id)
  assert.ok(row)
  assert.match(row.metadata, /medicalProblems/)
  assert.ok(!row.metadata.includes('Diabetes'), 'medical values must not be copied into the audit log')
})

test('4. successful and failed logins are recorded', async () => {
  const ok = auditCount('LOGIN_SUCCESS')
  const bad = auditCount('LOGIN_FAILURE')
  await api.login('doc')
  await api.login('doc', 'not-the-password-1')
  await api.login('ghost-user', 'whatever-123')
  assert.equal(auditCount('LOGIN_SUCCESS'), ok + 1)
  assert.equal(auditCount('LOGIN_FAILURE'), bad + 2)
  const failure = database.one("SELECT * FROM audit_log WHERE action = 'LOGIN_FAILURE' ORDER BY id DESC LIMIT 1")
  assert.equal(failure.result, 'Failure')
  assert.ok(!String(failure.metadata).includes('whatever-123'), 'passwords are never logged')
})

test('5. role changes are recorded with before and after', async () => {
  const created = await api.call('POST', '/admin/users', { token: admin, body: { username: 'newnurse', fullName: 'New Nurse', role: 'nurse', password: 'Nurse-pass-77' } })
  assert.equal(created.status, 201)
  const changed = await api.call('PATCH', `/admin/users/${created.body.id}`, { token: admin, body: { role: 'receptionist' } })
  assert.equal(changed.status, 200)
  const row = database.one("SELECT * FROM audit_log WHERE action = 'ROLE_CHANGE' AND entity_id = ?", created.body.id)
  assert.deepEqual(JSON.parse(row.metadata), { before: 'nurse', after: 'receptionist' })
  assert.ok(!database.one("SELECT metadata FROM audit_log WHERE action = 'USER_CREATE' AND entity_id = ?", created.body.id).metadata.includes('Nurse-pass-77'))
})

test('6. audit events are stored persistently (visible from a new database connection)', () => {
  assert.ok(config.paths.database.startsWith(dataDir), 'tests must never touch the real database')
  const second = new DatabaseSync(config.paths.database, { readOnly: true })
  const count = second.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n
  second.close()
  assert.ok(count > 5)
})

test('7a. the audit table refuses UPDATE and DELETE (append-only)', () => {
  assert.throws(() => database.run("UPDATE audit_log SET action = 'X'"), /append-only/)
  assert.throws(() => database.run('DELETE FROM audit_log'), /append-only/)
})

test('7b. non-administrators cannot read the audit log, and no route can change it', async () => {
  assert.equal((await api.call('GET', '/admin/audit', { token: doctor })).status, 403)
  assert.equal((await api.call('GET', '/admin/audit', { token: reception })).status, 403)
  const list = await api.call('GET', '/admin/audit?pageSize=5', { token: admin })
  assert.equal(list.status, 200)
  const id = list.body.items[0].event_id
  assert.equal((await api.call('DELETE', `/admin/audit/${id}`, { token: admin })).status, 404)
  assert.equal((await api.call('PATCH', `/admin/audit/${id}`, { token: admin, body: { action: 'X' } })).status, 404)
  // The denied attempts above were themselves recorded
  assert.ok(auditCount('ACCESS_DENIED', "AND username = 'doc'") >= 1)
})

test('audit filters and CSV export work for administrators', async () => {
  const filtered = await api.call('GET', '/admin/audit?action=LOGIN_FAILURE&result=Failure', { token: admin })
  assert.ok(filtered.body.items.every((e) => e.action === 'LOGIN_FAILURE'))
  const csv = await api.call('GET', '/admin/audit/export?category=auth', { token: admin })
  assert.equal(csv.status, 200)
  assert.match(csv.body, /event_id,occurred_at,username/)
})
