// =========================================================
// labService.js  (v2.7, doctor's request)
// Lab results kept in the database with their date, a fixed unit per
// test (reference/labTests.js) and the user who entered them. They are
// shown in the patient record and added to the de-identified context
// used by decision support and summaries.
// =========================================================
const database = require('../db/database')
const audit = require('./auditService')
const patientService = require('./patientService')
const v = require('../utils/validate')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const { badRequest, notFound, forbidden } = require('../utils/errors')
const { LAB_BY_CODE } = require('../reference/labTests')

function toApi(r) {
  return {
    id: r.id, patientId: r.patient_id, visitId: r.visit_id, testCode: r.test_code, testName: r.test_name,
    value: r.value, valueText: r.value_text, unit: r.unit, takenAt: r.taken_at, note: r.note,
    enteredBy: r.entered_by, enteredByName: r.entered_by_name || null, createdAt: r.created_at,
  }
}

function list(patientId) {
  patientService.getRow(patientId)
  return database.all(
    `SELECT l.*, u.full_name AS entered_by_name FROM lab_results l LEFT JOIN users u ON u.id = l.entered_by
      WHERE l.patient_id = ? ORDER BY l.taken_at DESC, l.created_at DESC LIMIT 500`, patientId,
  ).map(toApi)
}

function add(req, body) {
  const patientId = v.text(body, 'patientId', { required: true, max: 40 })
  patientService.getRow(patientId)
  const test = LAB_BY_CODE[String(body.testCode || '')]
  if (!test) throw badRequest('Choose a test from the list')
  const takenAt = v.text(body, 'takenAt', { required: true, max: 10 })
  if (!/^\d{4}-\d{2}-\d{2}$/.test(takenAt) || Number.isNaN(Date.parse(takenAt))) throw badRequest('Date must look like 2026-12-08')
  if (takenAt > new Date().toISOString().slice(0, 10)) throw badRequest('The test date cannot be in the future')
  const row = { id: nextId('lab_results'), patient_id: patientId, visit_id: v.text(body, 'visitId', { max: 40 }) || null, test_code: test.code, test_name: test.name, unit: test.unit, taken_at: takenAt, note: v.text(body, 'note', { max: 300 }) || null, entered_by: req.user.id, created_at: now(), value: null, value_text: null }
  if (test.kind === 'number') {
    // The unit is fixed by the test; any unit sent by the client is ignored
    row.value = v.number(body, 'value', { required: true, min: 0, max: test.max })
  } else {
    row.value_text = v.text(body, 'valueText', { required: true, max: 300 })
  }
  database.insert('lab_results', row)
  audit.record(req, { action: 'LAB_RESULT_ADD', entityType: 'patient', entityId: patientId, metadata: { labId: row.id, test: test.code } })
  return toApi({ ...row, entered_by_name: req.user.fullName })
}

function remove(req, id) {
  const row = database.one('SELECT * FROM lab_results WHERE id = ?', id)
  if (!row) throw notFound('Lab result')
  if (row.entered_by !== req.user.id && req.user.role !== 'doctor') throw forbidden('Only the person who entered it, or a doctor, can delete a lab result')
  database.run('DELETE FROM lab_results WHERE id = ?', id)
  audit.record(req, { action: 'LAB_RESULT_DELETE', entityType: 'patient', entityId: row.patient_id, metadata: { labId: id, test: row.test_code } })
  return { deleted: true }
}

// Short lines for the de-identified clinical context (latest result of each test)
function contextLines(patientId) {
  const rows = database.all('SELECT test_name, value, value_text, unit, taken_at FROM lab_results WHERE patient_id = ? ORDER BY taken_at DESC LIMIT 60', patientId)
  const seen = new Set()
  const out = []
  for (const r of rows) {
    if (seen.has(r.test_name)) continue
    seen.add(r.test_name)
    out.push(`- ${r.test_name}: ${r.value !== null && r.value !== undefined ? `${r.value} ${r.unit}` : r.value_text} (${r.taken_at})`)
  }
  return out
}

module.exports = { list, add, remove, contextLines }
