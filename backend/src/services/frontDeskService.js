// =========================================================
// frontDeskService.js   (v2.6)
// Reception work lists:
//   - urgent requests from the patient app (open until handled)
//   - booking requests from the patient app (approve / decline)
//   - appointment reminders: in-app reminders are sent automatically the
//     day before; reception also gets WhatsApp / SMS links to send by hand
//   - insurance approval before billing
// Also: alert states (seen / dismissed) kept per user on the server.
// =========================================================
const config = require('../config')
const database = require('../db/database')
const audit = require('./auditService')
const notifications = require('./notificationService')
const appointmentService = require('./appointmentService')
const { nextId } = require('../utils/ids')
const { now, ageFrom } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, notFound } = require('../utils/errors')

const clinicTime = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: config.clinic.timezone, weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

// ---------- Urgent requests ----------
function createUrgent(req, patientId, text) {
  const id = nextId('urgent_requests')
  database.insert('urgent_requests', { id, patient_id: patientId, text, status: 'Open', created_at: now(), created_by: req.user.id })
  return id
}

function listUrgent({ status = 'Open' } = {}) {
  const rows = database.all(
    `SELECT u.*, p.full_name AS patient_name, p.phone, p.guardian_phone, p.date_of_birth, p.is_child, h.full_name AS handled_name
       FROM urgent_requests u JOIN patients p ON p.id = u.patient_id LEFT JOIN users h ON h.id = u.handled_by
      ${status === 'All' ? '' : 'WHERE u.status = ?'} ORDER BY u.created_at DESC LIMIT 100`,
    ...(status === 'All' ? [] : [status]),
  )
  return rows.map((r) => ({
    id: r.id, patientId: r.patient_id, patientName: r.patient_name, phone: r.phone || r.guardian_phone, age: ageFrom(r.date_of_birth), isChild: Boolean(r.is_child),
    text: r.text, status: r.status, createdAt: r.created_at, handledAt: r.handled_at, handledBy: r.handled_name, outcome: r.outcome,
  }))
}

function handleUrgent(req, id, body) {
  const row = database.one('SELECT * FROM urgent_requests WHERE id = ?', id)
  if (!row) throw notFound('Urgent request')
  if (row.status === 'Handled') return listUrgent({ status: 'All' }).find((r) => r.id === id)
  const outcome = v.text(body, 'outcome', { max: 300 }) || 'Called the patient'
  database.update('urgent_requests', id, { status: 'Handled', handled_at: now(), handled_by: req.user.id, outcome })
  audit.record(req, { action: 'URGENT_HANDLED', entityType: 'patient', entityId: row.patient_id, metadata: { requestId: id, outcome } })
  notifications.sendToPatient(row.patient_id, { title: 'The clinic received your urgent request', body: outcome, linkPage: 'home', entityId: id })
  return listUrgent({ status: 'All' }).find((r) => r.id === id)
}

// ---------- Booking requests from the patient app ----------
const bookingRequests = () => appointmentService.list({ status: 'Requested', from: new Date(Date.now() - 3600000).toISOString() })

// ---------- Reminders ----------
// In-app reminder for every booked appointment in the next 24 hours, once
function sendDueReminders() {
  const soon = database.all(
    "SELECT id, patient_id, starts_at FROM appointments WHERE status = 'Booked' AND reminded_at IS NULL AND starts_at > ? AND starts_at <= ?",
    new Date().toISOString(), new Date(Date.now() + 24 * 3600000).toISOString(),
  )
  for (const a of soon) {
    notifications.sendToPatient(a.patient_id, { title: 'Appointment reminder', body: `Your appointment is on ${clinicTime(a.starts_at)}. Reply in the app if you cannot come.`, linkPage: 'book', entityId: a.id })
    database.update('appointments', a.id, { reminded_at: now() })
  }
  return soon.length
}

// Tomorrow's booked appointments for reception to remind by WhatsApp / SMS
function reminderList() {
  const from = new Date()
  from.setDate(from.getDate() + 1)
  from.setHours(0, 0, 0, 0)
  const to = new Date(from.getTime() + 86400000)
  return appointmentService.list({ from: from.toISOString(), to: to.toISOString() })
    .filter((a) => ['Booked', 'Requested'].includes(a.status))
    .map((a) => ({ ...a, remindedAt: (database.one('SELECT reminded_at FROM appointments WHERE id = ?', a.id) || {}).reminded_at || null }))
}

function markReminded(req, id) {
  appointmentService.getById(id)
  database.update('appointments', id, { reminded_at: now() })
  audit.record(req, { action: 'APPOINTMENT_REMINDED', entityType: 'appointment', entityId: id })
  return { id, remindedAt: now() }
}

// ---------- Insurance approval ----------
const INSURANCE_STATUSES = ['Pending', 'Approved', 'Rejected']
function setInsurance(req, id, body) {
  appointmentService.getById(id)
  const status = v.oneOf(body, 'status', INSURANCE_STATUSES, { required: true })
  const approvalNo = v.text(body, 'approvalNo', { max: 60 })
  if (status === 'Approved' && !approvalNo) throw badRequest('Enter the insurance approval number')
  database.update('appointments', id, { insurance_status: status, approval_no: status === 'Approved' ? approvalNo : null, updated_at: now() })
  audit.record(req, { action: 'INSURANCE_' + status.toUpperCase(), entityType: 'appointment', entityId: id, metadata: { approvalNo } })
  return { id, insuranceStatus: status, approvalNo: status === 'Approved' ? approvalNo : null }
}

// Alert states live in notificationService (platform); re-exported here for older callers
const { alertStates, setAlertStates } = notifications

module.exports = {
  createUrgent, listUrgent, handleUrgent, bookingRequests, sendDueReminders, reminderList, markReminded,
  setInsurance, INSURANCE_STATUSES, alertStates, setAlertStates,
}
