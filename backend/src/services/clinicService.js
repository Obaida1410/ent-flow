// =========================================================
// clinicService.js
// Smaller clinic records that each need only a few functions:
// referrals, audiograms, patient intake, before-your-surgery
// checklists, invoices and stock.
// =========================================================
const database = require('../db/database')
const audit = require('./auditService')
const notifications = require('./notificationService')
const patientService = require('./patientService')
const optionService = require('./optionService')
const surgeryPrep = require('../reference/surgeryPrep')
const { nextId } = require('../utils/ids')
const { now, isIsoDate } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, notFound } = require('../utils/errors')

// ---------- Referrals ----------
function referralToApi(r) {
  return { id: r.id, patientId: r.patient_id, patientName: r.patient_name, direction: r.direction, counterpart: r.counterpart, reason: r.reason, letter: r.letter, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at }
}

function listReferrals(query = {}) {
  const params = []
  let where = ''
  if (query.patientId) { where = 'WHERE r.patient_id = ?'; params.push(query.patientId) }
  return database.all(`SELECT r.*, p.full_name AS patient_name FROM referrals r JOIN patients p ON p.id = r.patient_id ${where} ORDER BY r.updated_at DESC`, ...params).map(referralToApi)
}

function saveReferral(req, id, body) {
  const values = {
    counterpart: v.text(body, 'counterpart', { required: !id, max: 160 }), reason: v.text(body, 'reason', { max: 300 }),
    letter: v.text(body, 'letter', { max: 10000 }), status: v.text(body, 'status', { max: 40 }),
  }
  for (const key of Object.keys(values)) if (values[key] === null) delete values[key]
  if (id) {
    if (!database.one('SELECT id FROM referrals WHERE id = ?', id)) throw notFound('Referral')
    database.update('referrals', id, { ...values, updated_at: now() })
    audit.record(req, { action: 'REFERRAL_UPDATE', entityType: 'referral', entityId: id, metadata: { status: values.status } })
  } else {
    const patientId = v.text(body, 'patientId', { required: true, max: 20 })
    patientService.getRow(patientId)
    id = nextId('referrals')
    database.insert('referrals', { id, patient_id: patientId, direction: v.oneOf(body, 'direction', ['Incoming', 'Outgoing'], { required: true }), status: 'Draft', ...values, created_by: req.user.id, created_at: now(), updated_at: now() })
    audit.record(req, { action: 'REFERRAL_CREATE', entityType: 'referral', entityId: id, metadata: { patientId } })
  }
  optionService.remember('referralCounterpart', values.counterpart)
  return referralToApi(database.one('SELECT r.*, p.full_name AS patient_name FROM referrals r JOIN patients p ON p.id = r.patient_id WHERE r.id = ?', id))
}

// ---------- Audiograms ----------
const FREQUENCIES = [250, 500, 1000, 2000, 4000, 8000]

function audiogramToApi(a) {
  return a && {
    id: a.id, patientId: a.patient_id, visitId: a.visit_id, testDate: a.test_date, frequencies: database.parseJson(a.frequencies, FREQUENCIES),
    right: database.parseJson(a.right_db, []), left: database.parseJson(a.left_db, []), tympanometryRight: a.tympanometry_right, tympanometryLeft: a.tympanometry_left,
    enteredBy: a.entered_by_name || a.entered_by, createdAt: a.created_at,
  }
}

function listAudiograms(patientId) {
  return database.all('SELECT a.*, u.full_name AS entered_by_name FROM audiograms a LEFT JOIN users u ON u.id = a.entered_by WHERE a.patient_id = ? ORDER BY a.test_date DESC, a.created_at DESC', patientId).map(audiogramToApi)
}

function createAudiogram(req, body) {
  const patientId = v.text(body, 'patientId', { required: true, max: 20 })
  patientService.getRow(patientId)
  const thresholds = (side) => {
    // Frequencies that were not tested may be left empty (null): work with what is available
    const values = v.list(body, side, { max: 6 })
    while (values.length < FREQUENCIES.length) values.push(null)
    return values.map((x) => {
      if (x === null || x === undefined || x === '') return null
      const n = Number(x)
      if (!Number.isFinite(n) || n < -10 || n > 120) throw badRequest('Thresholds must be between -10 and 120 dB HL')
      return n
    })
  }
  const right = thresholds('right')
  const left = thresholds('left')
  if (![...right, ...left].some((x) => x !== null)) throw badRequest('Enter at least one threshold')
  const testDate = v.text(body, 'testDate', { max: 10 }) || now().slice(0, 10)
  if (!isIsoDate(testDate)) throw badRequest('testDate must be yyyy-mm-dd')
  const row = {
    id: nextId('audiograms'), patient_id: patientId, visit_id: v.text(body, 'visitId', { max: 20 }), test_date: testDate, frequencies: FREQUENCIES,
    right_db: right, left_db: left, tympanometry_right: v.text(body, 'tympanometryRight', { max: 20 }), tympanometry_left: v.text(body, 'tympanometryLeft', { max: 20 }),
    entered_by: req.user.id, created_at: now(),
  }
  database.insert('audiograms', row)
  audit.record(req, { action: 'AUDIOGRAM_CREATE', entityType: 'audiogram', entityId: row.id, metadata: { patientId } })
  return listAudiograms(patientId)[0]
}

// ---------- Patient intake ("Before your visit") ----------
function submitIntake(req, patientId, body) {
  patientService.getRow(patientId)
  const answers = v.object(body, 'answers', { required: true })
  const json = JSON.stringify(answers)
  if (json.length > 20000) throw badRequest('Intake is too long')
  const id = nextId('intakes')
  database.insert('intakes', { id, patient_id: patientId, answers: json, status: 'Submitted', submitted_by: req.user.id, created_at: now() })
  audit.record(req, { action: 'INTAKE_SUBMIT', entityType: 'patient', entityId: patientId, metadata: { intakeId: id } })
  notifications.send({ role: 'receptionist', title: 'Intake finished', body: `${patientService.getRow(patientId).full_name} sent the history form`, linkPage: 'queue', entityId: patientId })
  return { id, status: 'Submitted' }
}

// Reception marks the intake as done when the patient filled the paper form
// at the desk (or answered by phone). It counts as complete in the queue.
function markIntakeAtDesk(req, patientId, body = {}) {
  patientService.getRow(patientId)
  const note = v.text(body, 'note', { max: 300 }) || 'History taken on paper at reception'
  const id = nextId('intakes')
  database.insert('intakes', { id, patient_id: patientId, answers: JSON.stringify({ source: 'Front desk', note }), status: 'Submitted', submitted_by: req.user.id, created_at: now() })
  audit.record(req, { action: 'INTAKE_DESK', entityType: 'patient', entityId: patientId, metadata: { intakeId: id } })
  return { id, status: 'Submitted' }
}

function latestIntake(patientId) {
  const row = database.one('SELECT * FROM intakes WHERE patient_id = ? ORDER BY created_at DESC LIMIT 1', patientId)
  return row && { id: row.id, answers: database.parseJson(row.answers, {}), status: row.status, createdAt: row.created_at, confirmedAt: row.confirmed_at }
}

// The doctor confirms the patient's answers; allergies and medicines are copied into the record
function confirmIntake(req, intakeId) {
  const row = database.one('SELECT * FROM intakes WHERE id = ?', intakeId)
  if (!row) throw notFound('Intake')
  if (row.confirmed_at) return latestIntake(row.patient_id)
  const answers = database.parseJson(row.answers, {})
  const existingMeds = patientService.listMedications(row.patient_id).map((m) => m.name.toLowerCase())
  for (const name of answers.medicines || []) if (!existingMeds.includes(String(name).toLowerCase())) patientService.addMedication(req, row.patient_id, { name: String(name) }, 'Patient intake')
  const existingAllergies = patientService.listAllergies(row.patient_id).map((a) => a.substance.toLowerCase())
  for (const a of answers.allergies || []) {
    if (a && a.substance && !existingAllergies.includes(String(a.substance).toLowerCase())) patientService.addAllergy(req, row.patient_id, { type: a.type || 'Drug', substance: String(a.substance), reaction: a.reaction || null })
  }
  database.run("UPDATE intakes SET status = 'Confirmed', confirmed_by = ?, confirmed_at = ? WHERE id = ?", req.user.id, now(), intakeId)
  audit.record(req, { action: 'INTAKE_CONFIRM', entityType: 'patient', entityId: row.patient_id, metadata: { intakeId } })
  return latestIntake(row.patient_id)
}

// ---------- Before your surgery ----------
function prepToApi(p) {
  return p && {
    id: p.id, patientId: p.patient_id, patientName: p.patient_name, procedure: p.procedure, surgeryDate: p.surgery_date, arrivalTime: p.arrival_time,
    checklist: database.parseJson(p.checklist, []), notes: p.notes, status: p.status, createdAt: p.created_at, updatedAt: p.updated_at,
  }
}

function listPreps(query = {}) {
  const params = []
  let where = ''
  if (query.patientIds) { where = `WHERE s.patient_id IN (${query.patientIds.map(() => '?').join(',') || "''"})`; params.push(...query.patientIds) }
  else if (query.patientId) { where = 'WHERE s.patient_id = ?'; params.push(query.patientId) }
  return database.all(`SELECT s.*, p.full_name AS patient_name FROM surgery_preps s JOIN patients p ON p.id = s.patient_id ${where} ORDER BY s.surgery_date`, ...params).map(prepToApi)
}

function getPrep(id) {
  const row = database.one('SELECT s.*, p.full_name AS patient_name FROM surgery_preps s JOIN patients p ON p.id = s.patient_id WHERE s.id = ?', id)
  if (!row) throw notFound('Surgery preparation')
  return prepToApi(row)
}

function createPrep(req, body) {
  const patientId = v.text(body, 'patientId', { required: true, max: 20 })
  const patient = patientService.getRow(patientId)
  const procedure = v.text(body, 'procedure', { required: true, max: 120 })
  const surgeryDate = v.text(body, 'surgeryDate', { max: 10 })
  if (surgeryDate && !isIsoDate(surgeryDate)) throw badRequest('surgeryDate must be yyyy-mm-dd')
  const id = nextId('surgery_preps')
  database.insert('surgery_preps', {
    id, patient_id: patientId, procedure, surgery_date: surgeryDate, arrival_time: v.text(body, 'arrivalTime', { max: 10 }),
    checklist: surgeryPrep.checklistFor(procedure, { isChild: Boolean(patient.is_child) }), notes: v.text(body, 'notes', { max: 2000 }),
    status: 'Scheduled', created_by: req.user.id, created_at: now(), updated_at: now(),
  })
  audit.record(req, { action: 'SURGERY_PREP_CREATE', entityType: 'surgery_prep', entityId: id, metadata: { patientId, procedure } })
  notifications.sendToPatient(patientId, { title: 'Before your surgery', body: `Your ${procedure} preparation checklist is ready.`, linkPage: 'surgery', entityId: id })
  return getPrep(id)
}

// Staff can edit everything; a patient can only tick checklist items
function updatePrep(req, id, body) {
  const prep = getPrep(id)
  const changes = {}
  if (Array.isArray(body.checklist)) {
    const byId = Object.fromEntries(body.checklist.map((i) => [i.id, i]))
    changes.checklist = req.user.role === 'patient'
      ? prep.checklist.map((item) => ({ ...item, done: byId[item.id] ? Boolean(byId[item.id].done) : item.done }))
      : body.checklist.slice(0, 60).map((i) => ({ id: String(i.id).slice(0, 40), group: String(i.group || 'Other').slice(0, 40), text: String(i.text || '').slice(0, 400), textAr: i.textAr ? String(i.textAr).slice(0, 400) : '', ref: String(i.ref || 'clinic').slice(0, 40), done: Boolean(i.done) }))
  }
  if (req.user.role !== 'patient') {
    for (const [key, column] of [['surgeryDate', 'surgery_date'], ['arrivalTime', 'arrival_time'], ['notes', 'notes'], ['status', 'status']]) {
      if (body[key] !== undefined) changes[column] = v.text(body, key, { max: 2000 })
    }
  }
  if (!Object.keys(changes).length) return prep
  database.update('surgery_preps', id, { ...changes, updated_at: now() })
  audit.record(req, { action: 'SURGERY_PREP_UPDATE', entityType: 'surgery_prep', entityId: id, metadata: { changed: Object.keys(changes) } })
  return getPrep(id)
}

// ---------- Billing and stock ----------
function createInvoice(req, body) {
  const patientId = v.text(body, 'patientId', { required: true, max: 20 })
  patientService.getRow(patientId)
  const items = v.list(body, 'items', { required: true, max: 20 }).map((i) => ({ name: String(i.name || '').slice(0, 120), amount: Number(i.amount) || 0 }))
  if (!items.length || items.some((i) => !i.name || i.amount < 0)) throw badRequest('Each invoice item needs a name and a positive amount')
  const appointmentId = v.text(body, 'appointmentId', { max: 20 })
  // v2.6: an insured patient needs the insurer's approval first (or pays as self-pay)
  const payer = patientService.getRow(patientId).payer || ''
  if (appointmentId && payer.startsWith('Insurance') && !body.selfPay) {
    const appt = database.one('SELECT insurance_status, approval_no FROM appointments WHERE id = ?', appointmentId)
    if (!appt || appt.insurance_status !== 'Approved') throw badRequest(`${payer.slice(11) || 'Insurance'}: record the approval number first, or bill as self-pay`)
    items.push({ name: `${payer} approval ${appt.approval_no}`, amount: 0 })
  }
  const id = nextId('invoices')
  database.insert('invoices', { id, patient_id: patientId, appointment_id: appointmentId, items, amount: items.reduce((s, i) => s + i.amount, 0), status: body.paid ? 'Paid' : 'Unpaid', created_by: req.user.id, created_at: now(), paid_at: body.paid ? now() : null })
  audit.record(req, { action: body.paid ? 'INVOICE_PAID' : 'INVOICE_CREATE', entityType: 'invoice', entityId: id, metadata: { appointmentId } })
  return database.one('SELECT * FROM invoices WHERE id = ?', id)
}

// Completed visits today that have no invoice yet
function readyForBilling() {
  return database.all(
    `SELECT a.id AS appointmentId, a.patient_id AS patientId, p.full_name AS patientName, a.reason, a.visit_type AS visitType,
            p.payer, CASE WHEN p.payer LIKE 'Insurance%' THEN COALESCE(a.insurance_status, 'Pending') ELSE NULL END AS insuranceStatus, a.approval_no AS approvalNo
       FROM appointments a JOIN patients p ON p.id = a.patient_id
      WHERE a.status = 'Completed' AND substr(a.starts_at, 1, 10) >= date('now', '-1 day')
        AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.appointment_id = a.id)`,
  )
}

function stockAlerts() {
  return database.all('SELECT * FROM stock_items ORDER BY name').map((s) => {
    const daysToExpiry = s.expires_at ? Math.ceil((new Date(s.expires_at) - Date.now()) / 86400000) : null
    const level = s.quantity < s.minimum ? 'Low' : daysToExpiry !== null && daysToExpiry <= 30 ? 'Soon' : 'OK'
    const detail = level === 'Soon' ? `Expires in ${daysToExpiry} days` : `${s.quantity} left, minimum ${s.minimum}`
    return { id: s.id, item: s.name, quantity: s.quantity, minimum: s.minimum, expiresAt: s.expires_at, level, detail }
  }).filter((s) => s.level !== 'OK')
}

module.exports = {
  markIntakeAtDesk,
  listReferrals, saveReferral, listAudiograms, createAudiogram, FREQUENCIES, submitIntake, latestIntake, confirmIntake,
  listPreps, getPrep, createPrep, updatePrep, createInvoice, readyForBilling, stockAlerts,
}
