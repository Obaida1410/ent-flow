// =========================================================
// patientService.js
// Patients, their allergies, current medications and the
// patient-level part of the medical history sheet.
// Children carry their parent / guardian attributes on the record.
// =========================================================
const database = require('../db/database')
const audit = require('./auditService')
const optionService = require('./optionService')
const { cleanSheet } = require('../reference/sheetSchema')
const { nextId } = require('../utils/ids')
const { now, ageFrom, isIsoDate } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, notFound } = require('../utils/errors')

// Form field name -> database column, for the editable patient fields
const FIELDS = {
  fullName: 'full_name', sex: 'sex', dateOfBirth: 'date_of_birth', phone: 'phone', nationalId: 'national_id',
  residence: 'residence', maritalStatus: 'marital_status', occupation: 'occupation', payer: 'payer', language: 'language',
  bloodGroup: 'blood_group', isChild: 'is_child', guardianName: 'guardian_name', guardianRelation: 'guardian_relation',
  guardianPhone: 'guardian_phone', guardianNationalId: 'guardian_national_id', guardianOccupation: 'guardian_occupation',
  guardianEducation: 'guardian_education', schoolGrade: 'school_grade', birthHistory: 'birth_history',
  vaccinationStatus: 'vaccination_status', weightKg: 'weight_kg', notes: 'notes', consentAt: 'consent_at',
}
// Fields whose typed values are remembered for autocomplete
const REMEMBERED = { residence: 'residence', occupation: 'occupation', payer: 'payer', guardianRelation: 'guardianRelation', guardianOccupation: 'occupation' }

function toApi(row) {
  if (!row) return null
  const out = { id: row.id, fileNo: row.file_no }
  for (const [key, column] of Object.entries(FIELDS)) out[key] = row[column]
  out.isChild = Boolean(row.is_child)
  out.age = ageFrom(row.date_of_birth)
  out.archived = Boolean(row.archived_at)
  out.createdAt = row.created_at
  out.updatedAt = row.updated_at
  return out
}

function cleanFields(body, { partial }) {
  const out = {}
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key)
  if (!partial || has('fullName')) out.full_name = v.personName(body.fullName)
  if (has('sex')) out.sex = v.oneOf(body, 'sex', ['Male', 'Female'])
  if (has('dateOfBirth')) {
    const dob = v.text(body, 'dateOfBirth', { max: 10 })
    if (dob && (!isIsoDate(dob) || new Date(dob) > new Date())) throw badRequest('dateOfBirth must be a past date (yyyy-mm-dd)')
    out.date_of_birth = dob
  }
  if (has('phone')) out.phone = v.egyptMobile(body.phone, 'Phone')
  if (has('guardianPhone')) out.guardian_phone = v.egyptMobile(body.guardianPhone, 'Guardian phone')
  if (has('guardianName') && body.guardianName) out.guardian_name = v.personName(body.guardianName, 'Guardian name')
  for (const key of ['nationalId', 'residence', 'maritalStatus', 'occupation', 'payer', 'language', 'bloodGroup', 'guardianRelation',
    'guardianNationalId', 'guardianOccupation', 'guardianEducation', 'schoolGrade', 'birthHistory', 'vaccinationStatus', 'consentAt']) {
    if (has(key)) out[FIELDS[key]] = v.text(body, key, { max: 200 })
  }
  if (has('notes')) out.notes = v.text(body, 'notes', { max: 2000 })
  if (has('weightKg')) out.weight_kg = v.number(body, 'weightKg', { min: 0.5, max: 400 })
  if (has('isChild')) out.is_child = body.isChild ? 1 : 0

  // A child must have a guardian with a way to reach them
  const isChild = out.is_child !== undefined ? out.is_child : null
  if (isChild === 1 && (!body.guardianName || !body.guardianPhone)) throw badRequest('Guardian name and phone are required for a child')
  return out
}

function create(req, body, { selfRegistered = false } = {}) {
  const fields = cleanFields(body, { partial: false })
  if (fields.is_child === undefined && fields.date_of_birth) fields.is_child = ageFrom(fields.date_of_birth) < 18 ? 1 : 0
  const row = {
    id: nextId('patients'),
    file_no: nextId('file_no'),
    ...fields,
    created_at: now(),
    updated_at: now(),
    created_by: req.user ? req.user.id : null,
  }
  database.insert('patients', row)
  rememberOptions(body)
  if (!selfRegistered) audit.record(req, { action: 'PATIENT_CREATE', entityType: 'patient', entityId: row.id, metadata: { isChild: Boolean(row.is_child) } })
  return getById(row.id)
}

function update(req, id, body) {
  const before = getRow(id)
  const fields = cleanFields(body, { partial: true })
  if (fields.is_child === undefined && before.is_child && ('guardianName' in body || 'guardianPhone' in body)) {
    if (!(body.guardianName ?? before.guardian_name) || !(body.guardianPhone ?? before.guardian_phone)) throw badRequest('Guardian name and phone are required for a child')
  }
  const changes = {}
  for (const [column, value] of Object.entries(fields)) if (value !== before[column]) changes[column] = value
  if (Object.keys(changes).length === 0) return toApi(before)
  changes.updated_at = now()
  database.update('patients', id, changes)
  rememberOptions(body)
  // Demographic before/after values are kept, except identity numbers
  const hidden = ['national_id', 'guardian_national_id', 'notes']
  const diff = {}
  for (const column of Object.keys(changes)) if (column !== 'updated_at') diff[column] = hidden.includes(column) ? '(changed)' : { before: before[column], after: changes[column] }
  audit.record(req, { action: 'PATIENT_UPDATE', entityType: 'patient', entityId: id, metadata: { changes: diff } })
  return getById(id)
}

function archive(req, id) {
  const row = getRow(id)
  if (row.archived_at) return toApi(row)
  database.update('patients', id, { archived_at: now(), updated_at: now() })
  audit.record(req, { action: 'PATIENT_ARCHIVE', entityType: 'patient', entityId: id })
  return getById(id)
}

function restore(req, id) {
  const row = getRow(id)
  if (!row.archived_at) return toApi(row)
  database.update('patients', id, { archived_at: null, updated_at: now() })
  audit.record(req, { action: 'PATIENT_RESTORE', entityType: 'patient', entityId: id })
  return getById(id)
}

function getRow(id) {
  const row = database.one('SELECT * FROM patients WHERE id = ?', id)
  if (!row) throw notFound('Patient')
  return row
}

const getById = (id) => toApi(getRow(id))

function search(query = {}) {
  const term = (query.q || '').trim()
  const clauses = []
  const params = []
  if (query.archived === 'only') clauses.push('archived_at IS NOT NULL')
  else if (!query.includeArchived) clauses.push('archived_at IS NULL')
  if (term) {
    clauses.push('(full_name LIKE ? OR phone LIKE ? OR national_id = ? OR file_no LIKE ? OR id = ? OR guardian_name LIKE ? OR guardian_phone LIKE ?)')
    params.push(`%${term}%`, `%${term}%`, term, `%${term}%`, term.toUpperCase(), `%${term}%`, `%${term}%`)
  }
  if (query.ids) {
    const ids = query.ids
    clauses.push(`id IN (${ids.map(() => '?').join(',') || "''"})`)
    params.push(...ids)
  }
  const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''
  const limit = Math.min(200, Number(query.limit) || 50)
  return database.all(`SELECT * FROM patients ${where} ORDER BY updated_at DESC LIMIT ?`, ...params, limit).map(toApi)
}

// ---------- Allergies ----------
function listAllergies(patientId) {
  return database.all('SELECT * FROM allergies WHERE patient_id = ? ORDER BY created_at', patientId)
    .map((a) => ({ id: a.id, type: a.type, substance: a.substance, reaction: a.reaction, severity: a.severity }))
}

function addAllergy(req, patientId, body) {
  getRow(patientId)
  const row = {
    id: nextId('allergies'),
    patient_id: patientId,
    type: v.text(body, 'type', { required: true, max: 40 }),
    substance: v.text(body, 'substance', { required: true, max: 120 }),
    reaction: v.text(body, 'reaction', { max: 200 }),
    severity: v.text(body, 'severity', { max: 40 }),
    created_at: now(),
    created_by: req.user.id,
  }
  database.insert('allergies', row)
  optionService.remember('allergen', row.substance)
  audit.record(req, { action: 'ALLERGY_ADD', entityType: 'patient', entityId: patientId, metadata: { allergyId: row.id } })
  return listAllergies(patientId)
}

function removeAllergy(req, patientId, allergyId) {
  database.run('DELETE FROM allergies WHERE id = ? AND patient_id = ?', allergyId, patientId)
  audit.record(req, { action: 'ALLERGY_REMOVE', entityType: 'patient', entityId: patientId, metadata: { allergyId } })
  return listAllergies(patientId)
}

// ---------- Current medications ----------
function listMedications(patientId) {
  return database.all('SELECT * FROM medications WHERE patient_id = ? ORDER BY created_at', patientId)
    .map((m) => ({ id: m.id, name: m.name, dose: m.dose, status: m.status, source: m.source }))
}

function addMedication(req, patientId, body, source = 'Doctor') {
  getRow(patientId)
  const row = {
    id: nextId('medications'),
    patient_id: patientId,
    name: v.text(body, 'name', { required: true, max: 160 }),
    dose: v.text(body, 'dose', { max: 120 }),
    status: v.oneOf(body, 'status', ['Continue', 'Changed', 'Stopped', 'Completed']) || 'Continue',
    source,
    created_at: now(),
    updated_at: now(),
  }
  database.insert('medications', row)
  optionService.remember('drugs', row.name)
  audit.record(req, { action: 'MEDICATION_ADD', entityType: 'patient', entityId: patientId, metadata: { medicationId: row.id, source } })
  return listMedications(patientId)
}

function updateMedication(req, patientId, medicationId, body) {
  const status = v.oneOf(body, 'status', ['Continue', 'Changed', 'Stopped', 'Completed'], { required: true })
  database.run('UPDATE medications SET status = ?, updated_at = ? WHERE id = ? AND patient_id = ?', status, now(), medicationId, patientId)
  audit.record(req, { action: 'MEDICATION_UPDATE', entityType: 'patient', entityId: patientId, metadata: { medicationId, status } })
  return listMedications(patientId)
}

// ---------- Patient part of the medical history sheet ----------
function getHistory(patientId) {
  getRow(patientId)
  const row = database.one('SELECT * FROM medical_history WHERE patient_id = ?', patientId)
  return { data: row ? database.parseJson(row.data, {}) : {}, updatedAt: row ? row.updated_at : null }
}

function saveHistory(req, patientId, data) {
  const patient = getRow(patientId)
  let clean
  try { clean = cleanSheet(data, 'patient') } catch (error) { throw badRequest(error.message) }
  const before = getHistory(patientId).data
  database.run(
    `INSERT INTO medical_history (patient_id, data, updated_at, updated_by) VALUES (?, ?, ?, ?)
     ON CONFLICT(patient_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    patientId, JSON.stringify(clean), now(), req.user.id,
  )
  // Keep demographic columns in step with the sheet
  const sync = {}
  if (clean.residence && clean.residence !== patient.residence) sync.residence = clean.residence
  if (clean.maritalStatus && clean.maritalStatus !== patient.marital_status) sync.marital_status = clean.maritalStatus
  if (clean.work && clean.work !== patient.occupation) sync.occupation = clean.work
  if (Object.keys(sync).length) database.update('patients', patientId, { ...sync, updated_at: now() })

  optionService.rememberSheet(clean)
  audit.record(req, { action: 'HISTORY_UPDATE', entityType: 'patient', entityId: patientId, metadata: { changedFields: audit.changedFields(before, clean) } })
  return getHistory(patientId)
}

function rememberOptions(body) {
  for (const [key, field] of Object.entries(REMEMBERED)) if (body[key]) optionService.remember(field, body[key])
}

module.exports = {
  restore,
  toApi, create, update, archive, getById, getRow, search,
  listAllergies, addAllergy, removeAllergy, listMedications, addMedication, updateMedication, getHistory, saveHistory,
}
