// =========================================================
// appointmentService.js
// Booking, rescheduling, cancelling and the reception queue.
// Two appointments for the same doctor may not overlap.
// =========================================================
const config = require('../config')
const database = require('../db/database')
const audit = require('./auditService')
const notifications = require('./notificationService')
const patientService = require('./patientService')
const { OPTIONS } = require('../reference/options')
const { nextId } = require('../utils/ids')
const { now, isIsoDateTime, dayKey, ageFrom } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, conflict, notFound } = require('../utils/errors')

const STATUSES = OPTIONS.appointmentStatus

// "Sun 22 Nov 2026, 09:20" in the clinic's time zone, for notification texts
function clinicTime(iso) {
  return new Date(iso).toLocaleString('en-GB', { timeZone: config.clinic.timezone, weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function toApi(row) {
  if (!row) return null
  return {
    id: row.id, patientId: row.patient_id, doctorId: row.doctor_id, startsAt: row.starts_at, durationMin: row.duration_min,
    reason: row.reason, visitType: row.visit_type, status: row.status, room: row.room, flag: row.flag, notes: row.notes,
    checkedInAt: row.checked_in_at, createdAt: row.created_at,
    insuranceStatus: row.insurance_status || (String(row.patient_payer || '').startsWith('Insurance') ? 'Pending' : null), approvalNo: row.approval_no || null,
    payer: row.patient_payer || null, remindedAt: row.reminded_at || null,
    patientName: row.patient_name, patientAge: ageFrom(row.date_of_birth), patientPhone: row.patient_phone, isChild: Boolean(row.is_child),
    doctorName: row.doctor_name, intakeStatus: row.intake_status || 'Not started',
  }
}

const SELECT = `
  SELECT a.*, p.full_name AS patient_name, p.date_of_birth, COALESCE(p.phone, p.guardian_phone) AS patient_phone, p.is_child, p.payer AS patient_payer, u.full_name AS doctor_name,
         -- Intake counts as complete when the patient sent one in the 30 days before the visit
         (SELECT 'Complete' FROM intakes i WHERE i.patient_id = a.patient_id AND i.created_at >= date(a.starts_at, '-30 days') LIMIT 1) AS intake_status
    FROM appointments a JOIN patients p ON p.id = a.patient_id LEFT JOIN users u ON u.id = a.doctor_id`

function getRow(id) {
  const row = database.one(`${SELECT} WHERE a.id = ?`, id)
  if (!row) throw notFound('Appointment')
  return row
}

const getById = (id) => toApi(getRow(id))

function list(query = {}) {
  const clauses = []
  const params = []
  if (query.from) { clauses.push('a.starts_at >= ?'); params.push(query.from) }
  if (query.to) { clauses.push('a.starts_at < ?'); params.push(query.to) }
  if (query.date) { clauses.push("substr(a.starts_at, 1, 10) = ?"); params.push(query.date) }
  if (query.patientId) { clauses.push('a.patient_id = ?'); params.push(query.patientId) }
  if (query.patientIds) { clauses.push(`a.patient_id IN (${query.patientIds.map(() => '?').join(',') || "''"})`); params.push(...query.patientIds) }
  if (query.doctorId) { clauses.push('a.doctor_id = ?'); params.push(query.doctorId) }
  if (query.status) { clauses.push('a.status = ?'); params.push(query.status) }
  const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''
  return database.all(`${SELECT} ${where} ORDER BY a.starts_at LIMIT 1000`, ...params).map(toApi)
}

function assertNoOverlap(doctorId, startsAt, durationMin, exceptId = '') {
  if (!doctorId) return
  const start = new Date(startsAt).getTime()
  const end = start + durationMin * 60000
  const sameDay = database.all(
    "SELECT id, starts_at, duration_min FROM appointments WHERE doctor_id = ? AND id != ? AND status NOT IN ('Cancelled', 'No-show') AND substr(starts_at, 1, 10) = ?",
    doctorId, exceptId, startsAt.slice(0, 10),
  )
  const clash = sameDay.find((a) => {
    const s = new Date(a.starts_at).getTime()
    return s < end && start < s + a.duration_min * 60000
  })
  if (clash) throw conflict('The doctor already has an appointment at this time')
}

function defaultDoctorId() {
  const doctor = database.one("SELECT id FROM users WHERE role = 'doctor' AND is_active = 1 ORDER BY created_at LIMIT 1")
  return doctor ? doctor.id : null
}

// options.status: 'Requested' for a booking made by the patient in the app
function create(req, body, options = {}) {
  const patientId = v.text(body, 'patientId', { required: true, max: 20 })
  patientService.getRow(patientId)
  const startsAt = v.text(body, 'startsAt', { required: true, max: 40 })
  if (!isIsoDateTime(startsAt)) throw badRequest('startsAt must be a date and time')
  const durationMin = v.number(body, 'durationMin', { min: 5, max: 240 }) || 20
  const doctorId = v.text(body, 'doctorId', { max: 20 }) || defaultDoctorId()
  if (doctorId && !database.one("SELECT id FROM users WHERE id = ? AND role = 'doctor'", doctorId)) throw badRequest('doctorId is not a doctor')
  assertNoOverlap(doctorId, startsAt, durationMin)

  const row = {
    id: nextId('appointments'), patient_id: patientId, doctor_id: doctorId, starts_at: new Date(startsAt).toISOString(), duration_min: durationMin,
    reason: v.text(body, 'reason', { max: 120 }), visit_type: v.text(body, 'visitType', { max: 60 }) || 'New consultation',
    status: options.status === 'Requested' ? 'Requested' : 'Booked', room: v.text(body, 'room', { max: 40 }), flag: v.text(body, 'flag', { max: 40 }), notes: v.text(body, 'notes', { max: 1000 }),
    created_at: now(), updated_at: now(), created_by: req.user.id,
  }
  database.insert('appointments', row)
  audit.record(req, { action: 'APPOINTMENT_CREATE', entityType: 'appointment', entityId: row.id, metadata: { patientId, startsAt: row.starts_at, flag: row.flag } })

  if (row.flag === 'Urgent') {
    notifications.send({ role: 'doctor', level: 'red', title: 'Urgent booking', body: `${getRow(row.id).patient_name}: ${row.reason || 'urgent visit'} at ${clinicTime(row.starts_at)}`, linkPage: 'queue', entityId: row.id })
  }
  if (row.status === 'Requested') notifications.sendToPatient(patientId, { title: 'Booking request sent', body: `You asked for ${clinicTime(row.starts_at)}. Reception will confirm it.`, linkPage: 'book', entityId: row.id })
  else notifications.sendToPatient(patientId, { title: 'Appointment booked', body: `Your appointment is on ${clinicTime(row.starts_at)}.`, linkPage: 'home', entityId: row.id })
  return getById(row.id)
}

function update(req, id, body) {
  const before = getRow(id)
  const changes = {}
  if (body.startsAt !== undefined) {
    if (!isIsoDateTime(body.startsAt)) throw badRequest('startsAt must be a date and time')
    changes.starts_at = new Date(body.startsAt).toISOString()
  }
  if (body.durationMin !== undefined) changes.duration_min = v.number(body, 'durationMin', { min: 5, max: 240 })
  if (body.status !== undefined) changes.status = v.oneOf(body, 'status', STATUSES, { required: true })
  for (const [key, column] of [['reason', 'reason'], ['room', 'room'], ['flag', 'flag'], ['notes', 'notes'], ['visitType', 'visit_type']]) {
    if (body[key] !== undefined) changes[column] = v.text(body, key, { max: 1000 })
  }
  if (changes.starts_at || changes.duration_min) {
    assertNoOverlap(before.doctor_id, changes.starts_at || before.starts_at, changes.duration_min || before.duration_min, id)
  }
  if (changes.status === 'Checked in' && !before.checked_in_at) changes.checked_in_at = now()
  changes.updated_at = now()
  database.update('appointments', id, changes)

  if (changes.starts_at && changes.starts_at !== before.starts_at) {
    audit.record(req, { action: 'APPOINTMENT_RESCHEDULE', entityType: 'appointment', entityId: id, metadata: { before: before.starts_at, after: changes.starts_at } })
    notifications.sendToPatient(before.patient_id, { title: 'Appointment moved', body: `New time: ${clinicTime(changes.starts_at)}.`, linkPage: 'home', entityId: id })
  }
  if (changes.status && changes.status !== before.status) {
    const action = changes.status === 'Cancelled' ? 'APPOINTMENT_CANCEL' : 'APPOINTMENT_STATUS'
    audit.record(req, { action, entityType: 'appointment', entityId: id, metadata: { before: before.status, after: changes.status, reason: body.cancelReason || undefined } })
    if (before.status === 'Requested' && changes.status === 'Booked') notifications.sendToPatient(before.patient_id, { title: 'Appointment confirmed', body: `Reception confirmed your appointment on ${clinicTime(changes.starts_at || before.starts_at)}.`, linkPage: 'book', entityId: id })
    else if (before.status === 'Requested' && changes.status === 'Cancelled') notifications.sendToPatient(before.patient_id, { title: 'Booking request declined', body: `${body.cancelReason || 'The time is not available'}. Please choose another time.`, linkPage: 'book', entityId: id })
    else if (changes.status === 'Cancelled') notifications.sendToPatient(before.patient_id, { title: 'Appointment cancelled', body: `Your appointment on ${clinicTime(before.starts_at)} was cancelled.`, entityId: id })
  }
  return getById(id)
}

// Today's queue with wait times and counters for the reception screen
function queue(date = dayKey()) {
  const rows = list({ date }).filter((a) => !['Cancelled', 'Requested'].includes(a.status))
  const minutesSince = (iso) => (iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)) : null)
  const items = rows.map((a) => ({ ...a, waitMin: ['Checked in', 'Waiting'].includes(a.status) ? minutesSince(a.checkedInAt) : null }))
  return {
    date,
    items,
    counts: {
      waiting: items.filter((a) => ['Waiting', 'Checked in'].includes(a.status)).length,
      inVisit: items.filter((a) => a.status === 'In visit').length,
      intakeComplete: items.filter((a) => a.intakeStatus === 'Complete').length,
      total: items.length,
    },
  }
}

module.exports = { list, getById, create, update, queue, toApi, defaultDoctorId }
