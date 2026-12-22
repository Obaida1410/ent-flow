// =========================================================
// visitService.js
// A visit (consultation) and everything recorded in it: the visit part
// of the paper sheet, the structured note, anatomy findings, vitals,
// and the three-line treatment plan.
// =========================================================
const database = require('../db/database')
const audit = require('./auditService')
const optionService = require('./optionService')
const notifications = require('./notificationService')
const patientService = require('./patientService')
const { cleanSheet } = require('../reference/sheetSchema')
const { OPTIONS } = require('../reference/options')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, forbidden, notFound } = require('../utils/errors')
const { can } = require('../auth/permissions')

// Structured note, in sections by organ like the medical sheet (doctor's request):
// complaint & history, diagnosis, then one examination section per organ, then the plan.
const NOTE_FIELDS = ['Complaint', 'History', 'Diagnosis', 'Ear exam', 'Nose exam', 'Throat exam', 'Larynx & neck exam', 'Plan']
// Notes saved before this change used these keys; they are moved into the new sections
const LEGACY_NOTE_FIELDS = { 'Nose, throat': 'Nose exam', Assessment: 'Diagnosis' }

function normalizeNote(note) {
  const out = { ...(note || {}) }
  for (const [old, now] of Object.entries(LEGACY_NOTE_FIELDS)) {
    if (typeof out[old] === 'string' && out[old]) out[now] = out[now] ? `${out[now]}
${out[old]}` : out[old]
    delete out[old]
  }
  return out
}

function toApi(row) {
  if (!row) return null
  return {
    id: row.id, patientId: row.patient_id, appointmentId: row.appointment_id, doctorId: row.doctor_id, doctorName: row.doctor_name,
    visitDate: row.visit_date, visitNumber: row.visit_number, status: row.status, complaint: row.complaint, diagnosis: row.diagnosis,
    note: normalizeNote(database.parseJson(row.note, {})), sheet: database.parseJson(row.sheet, {}), examFindings: database.parseJson(row.exam_findings, []),
    vitals: database.parseJson(row.vitals, {}), createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
  }
}

function getRow(id) {
  const row = database.one('SELECT v.*, u.full_name AS doctor_name FROM visits v LEFT JOIN users u ON u.id = v.doctor_id WHERE v.id = ?', id)
  if (!row) throw notFound('Visit')
  return row
}

const getById = (id) => toApi(getRow(id))

function listForPatient(patientId) {
  return database.all('SELECT v.*, u.full_name AS doctor_name FROM visits v LEFT JOIN users u ON u.id = v.doctor_id WHERE v.patient_id = ? ORDER BY v.visit_date DESC', patientId).map(toApi)
}

function list(query = {}) {
  const clauses = []
  const params = []
  if (query.status) { clauses.push('v.status = ?'); params.push(query.status) }
  if (query.date) { clauses.push('substr(v.visit_date, 1, 10) = ?'); params.push(query.date) }
  const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''
  return database.all(
    `SELECT v.*, u.full_name AS doctor_name, p.full_name AS patient_name FROM visits v
       LEFT JOIN users u ON u.id = v.doctor_id JOIN patients p ON p.id = v.patient_id ${where} ORDER BY v.visit_date DESC LIMIT 100`, ...params,
  ).map((r) => ({ ...toApi(r), patientName: r.patient_name }))
}

// Opens a visit. If an appointment is given, it is marked "In visit".
function create(req, body) {
  const patientId = v.text(body, 'patientId', { required: true, max: 20 })
  patientService.getRow(patientId)
  const appointmentId = v.text(body, 'appointmentId', { max: 20 })
  if (appointmentId) {
    const open = database.one("SELECT id FROM visits WHERE appointment_id = ? AND status = 'In progress'", appointmentId)
    if (open) return getById(open.id)
  }
  const previous = database.one('SELECT COUNT(*) AS n FROM visits WHERE patient_id = ?', patientId).n
  const row = {
    id: nextId('visits'), patient_id: patientId, appointment_id: appointmentId, doctor_id: req.user.role === 'doctor' ? req.user.id : null,
    visit_date: now(), visit_number: previous + 1, status: 'In progress', complaint: v.text(body, 'complaint', { max: 500 }),
    note: {}, sheet: {}, exam_findings: [], vitals: {}, created_at: now(), updated_at: now(),
  }
  database.transaction(() => {
    database.insert('visits', row)
    if (appointmentId) database.run("UPDATE appointments SET status = 'In visit', updated_at = ? WHERE id = ? AND patient_id = ?", now(), appointmentId, patientId)
  })
  audit.record(req, { action: 'VISIT_CREATE', entityType: 'visit', entityId: row.id, metadata: { patientId, appointmentId, visitNumber: row.visit_number } })
  return getById(row.id)
}

function cleanNote(raw) {
  const note = normalizeNote(raw)
  const out = {}
  for (const field of NOTE_FIELDS) if (typeof note[field] === 'string') out[field] = note[field].slice(0, 5000)
  return out
}

function cleanFindings(findings) {
  if (!Array.isArray(findings)) throw badRequest('examFindings must be a list')
  return findings.slice(0, 100).map((f) => ({
    number: Number(f.number) || 0, regionId: String(f.regionId || '').slice(0, 20), finding: String(f.finding || '').slice(0, 200),
    location: String(f.location || '').slice(0, 200), comment: String(f.comment || '').slice(0, 500), category: String(f.categoryLabel || f.category || '').slice(0, 40),
    views: Array.isArray(f.views) ? f.views.map(String).slice(0, 10) : [], marks: Array.isArray(f.marks) ? f.marks.slice(0, 50) : [],
    color: /^#[0-9a-f]{6}$/i.test(f.color || '') ? f.color : null,
    tags: Array.isArray(f.tags) ? f.tags.map((t) => String(t).slice(0, 40)).slice(0, 20) : [],
    documentIds: Array.isArray(f.documentIds) ? f.documentIds.map((d) => String(d).slice(0, 20)).slice(0, 20) : [],
  }))
}

function cleanVitals(vitals) {
  const out = {}
  const numbers = { weightKg: [0.5, 400], heightCm: [30, 250], pulse: [20, 250], temperatureC: [30, 45], spo2: [50, 100], respiratoryRate: [5, 80] }
  for (const [key, [min, max]] of Object.entries(numbers)) {
    if (vitals[key] === undefined || vitals[key] === '' || vitals[key] === null) continue
    const n = Number(vitals[key])
    if (!Number.isFinite(n) || n < min || n > max) throw badRequest(`${key} must be between ${min} and ${max}`)
    out[key] = n
  }
  if (vitals.bloodPressure) {
    if (!/^\d{2,3}\/\d{2,3}$/.test(String(vitals.bloodPressure))) throw badRequest('bloodPressure must look like 120/80')
    out.bloodPressure = String(vitals.bloodPressure)
  }
  return out
}

// Saves any of: note, sheet, examFindings, vitals, complaint, diagnosis
function update(req, id, body) {
  const before = getRow(id)
  if (before.status === 'Completed' && !body.reopen && req.user.role !== 'doctor') throw badRequest('This visit is completed')
  // Vitals are recorded by the assistant (v2.6: not the doctor)
  if (body.vitals !== undefined && !can(req.user.role, 'vitals:write')) throw forbidden('Vitals are recorded by the assistant')
  // Nurses may only record vitals
  if (req.user.role === 'nurse' && Object.keys(body).some((k) => k !== 'vitals')) throw badRequest('Nurses can only record vitals')

  const changes = {}
  if (body.note !== undefined) changes.note = cleanNote(v.object(body, 'note', { required: true }))
  if (body.sheet !== undefined) {
    try { changes.sheet = cleanSheet(v.object(body, 'sheet', { required: true }), 'visit') } catch (error) { throw badRequest(error.message) }
    // The sheet's complaint and diagnosis also fill the visit columns used in lists
    if (changes.sheet.diagnosis) changes.diagnosis = changes.sheet.diagnosis.join('; ')
    if (changes.sheet.complaint) changes.complaint = [changes.sheet.complaint.join(', '), changes.sheet.complaintDuration].filter(Boolean).join(', ')
  }
  if (body.examFindings !== undefined) changes.exam_findings = cleanFindings(body.examFindings)
  if (body.vitals !== undefined) changes.vitals = { ...database.parseJson(before.vitals, {}), ...cleanVitals(v.object(body, 'vitals', { required: true })) }
  if (body.complaint !== undefined) changes.complaint = v.text(body, 'complaint', { max: 500 })
  if (body.diagnosis !== undefined) changes.diagnosis = v.text(body, 'diagnosis', { max: 1000 })
  if (Object.keys(changes).length === 0) return toApi(before)
  changes.updated_at = now()
  database.update('visits', id, changes)

  if (changes.sheet) optionService.rememberSheet(changes.sheet)
  if (changes.vitals && changes.vitals.weightKg) database.update('patients', before.patient_id, { weight_kg: changes.vitals.weightKg })

  const changed = Object.keys(changes).filter((k) => k !== 'updated_at')
  const sheetFields = changes.sheet ? audit.changedFields(database.parseJson(before.sheet, {}), changes.sheet) : []
  audit.record(req, { action: 'VISIT_UPDATE', entityType: 'visit', entityId: id, metadata: { changed, sheetFields } })
  if (changes.diagnosis !== undefined && changes.diagnosis !== before.diagnosis) {
    audit.record(req, { action: 'DIAGNOSIS_UPDATE', entityType: 'visit', entityId: id, metadata: { patientId: before.patient_id } })
  }
  return getById(id)
}

function complete(req, id) {
  const before = getRow(id)
  database.update('visits', id, { status: 'Completed', completed_at: now(), updated_at: now() })
  if (before.appointment_id) database.run("UPDATE appointments SET status = 'Completed', updated_at = ? WHERE id = ?", now(), before.appointment_id)
  audit.record(req, { action: 'VISIT_COMPLETE', entityType: 'visit', entityId: id })
  notifications.sendToPatient(before.patient_id, { title: 'Visit completed', body: 'Your visit summary and prescriptions are available in My health.', linkPage: 'home', entityId: id })
  return getById(id)
}

// ---------- Treatment plan (first, second and third line) ----------
function listPlans(visitId) {
  return database.all('SELECT * FROM treatment_plans WHERE visit_id = ? ORDER BY line', visitId).map((p) => ({
    id: p.id, line: p.line, approach: p.approach, plan: p.plan, medications: p.medications, procedure: p.procedure,
    switchIf: p.switch_if, reviewIn: p.review_in, status: p.status, updatedAt: p.updated_at,
  }))
}

function savePlans(req, visitId, body) {
  const visit = getRow(visitId)
  const lines = v.list(body, 'lines', { required: true, max: 3 })
  database.transaction(() => {
    for (const line of lines) {
      const number = Number(line.line)
      if (![1, 2, 3].includes(number)) throw badRequest('line must be 1, 2 or 3')
      const values = {
        approach: v.text(line, 'approach', { max: 60 }), plan: v.text(line, 'plan', { max: 3000 }), medications: v.text(line, 'medications', { max: 1000 }),
        procedure: v.text(line, 'procedure', { max: 300 }), switch_if: v.text(line, 'switchIf', { max: 300 }), review_in: v.text(line, 'reviewIn', { max: 100 }),
        status: v.oneOf(line, 'status', OPTIONS.treatmentStatus) || 'Planned',
      }
      const existing = database.one('SELECT id FROM treatment_plans WHERE visit_id = ? AND line = ?', visitId, number)
      if (existing) database.update('treatment_plans', existing.id, { ...values, updated_at: now() })
      else database.insert('treatment_plans', { id: nextId('treatment_plans'), visit_id: visitId, patient_id: visit.patient_id, line: number, ...values, created_at: now(), updated_at: now() })
      for (const [field, value] of [['treatmentApproach', values.approach], ['switchCriteria', values.switch_if], ['followUp', values.review_in]]) optionService.remember(field, value)
    }
  })
  audit.record(req, { action: 'TREATMENT_PLAN_UPDATE', entityType: 'visit', entityId: visitId, metadata: { lines: lines.map((l) => Number(l.line)) } })
  return listPlans(visitId)
}

module.exports = { toApi, getRow, getById, list, listForPatient, create, update, complete, listPlans, savePlans, NOTE_FIELDS }
