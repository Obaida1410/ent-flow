// =========================================================
// followupService.js
// Follow-up programs (e.g. 14 days after tonsillectomy), daily patient
// check-ins and the risk level (Green / Amber / Red).
//
// The level is decided on the server by fixed rules. The free-text note
// is scanned for warning words, which can only RAISE the level, never
// lower it. A Red check-in notifies every doctor immediately.
// =========================================================
const database = require('../db/database')
const audit = require('./auditService')
const notifications = require('./notificationService')
const patientService = require('./patientService')
const { nextId } = require('../utils/ids')
const { now, dayKey } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, notFound } = require('../utils/errors')

const LEVEL_ORDER = { Green: 0, Amber: 1, Red: 2 }
// "دم" (blood) must be a whole word, optionally with ال / ب / و in front, so that
// normal words that contain it, such as "عدم" or "قدم", do not raise an alert (#38)
const WARNING_WORDS = /blood|bleed|نزيف|(?<!\p{L})(?:و?ب?ال|ب|و)?دم(?!\p{L})|can'?t breathe|breathing|ضيق تنفس|faint|إغماء|vomit.*blood|high fever|stiff neck|swelling.*eye|double vision/iu

const BLEEDING = ['None', 'Streaks', 'Fresh blood']
const FLUIDS = ['Yes', 'With difficulty', 'Cannot']

// Applies the rules to one check-in. Returns { level, reasons }.
function assess({ pain, bleeding, fluids, temperature, note }) {
  const reasons = []
  let level = 'Green'
  const raise = (to, reason) => {
    reasons.push(reason)
    if (LEVEL_ORDER[to] > LEVEL_ORDER[level]) level = to
  }
  if (bleeding === 'Fresh blood') raise('Red', 'Fresh bleeding reported')
  if (fluids === 'Cannot') raise('Red', 'Cannot drink fluids')
  if (temperature !== null && temperature >= 38.5) raise('Red', `Temperature ${temperature} °C`)
  if (bleeding === 'Streaks') raise('Amber', 'Blood streaks reported')
  if (fluids === 'With difficulty') raise('Amber', 'Drinking with difficulty')
  if (pain !== null && pain >= 8) raise('Amber', `Pain ${pain} of 10`)
  if (temperature !== null && temperature >= 37.8 && temperature < 38.5) raise('Amber', `Temperature ${temperature} °C`)
  if (note && WARNING_WORDS.test(note)) raise(level === 'Green' ? 'Amber' : level, 'Warning words in the note')
  if (note && /fresh blood|نزيف|bleeding/i.test(note)) raise('Red', 'Note mentions bleeding')
  return { level, reasons }
}

function toApi(row) {
  if (!row) return null
  const day = Math.max(1, Math.floor((Date.now() - new Date(row.start_date).getTime()) / 86400000) + 1)
  const last = database.one('SELECT * FROM checkins WHERE followup_id = ? ORDER BY created_at DESC LIMIT 1', row.id)
  const recent = database.all('SELECT created_at FROM checkins WHERE followup_id = ?', row.id).map((c) => dayKey(c.created_at))
  // Missed check-ins: past program days (not today) without an answer
  let missed = 0
  for (let d = 1; d < Math.min(day, row.days_total); d++) {
    const date = dayKey(new Date(new Date(row.start_date).getTime() + (d - 1) * 86400000))
    if (!recent.includes(date)) missed++
  }
  return {
    id: row.id, patientId: row.patient_id, patientName: row.patient_name, patientAge: row.date_of_birth ? Math.floor((Date.now() - new Date(row.date_of_birth)) / 31557600000) : null,
    isChild: Boolean(row.is_child), program: row.program, startDate: row.start_date, daysTotal: row.days_total, day: Math.min(day, row.days_total),
    level: row.level, reason: row.reason, status: row.status, acknowledgedAt: row.acknowledged_at, acknowledgedBy: row.acknowledged_by,
    missed, lastCheckin: last ? { pain: last.pain, bleeding: last.bleeding, fluids: last.fluids, temperature: last.temperature, note: last.note, level: last.level, createdAt: last.created_at } : null,
  }
}

const SELECT = 'SELECT f.*, p.full_name AS patient_name, p.date_of_birth, p.is_child FROM followups f JOIN patients p ON p.id = f.patient_id'

function list(query = {}) {
  const clauses = ["f.status = 'Active'"]
  const params = []
  if (query.patientId) { clauses.push('f.patient_id = ?'); params.push(query.patientId) }
  if (query.patientIds) { clauses.push(`f.patient_id IN (${query.patientIds.map(() => '?').join(',') || "''"})`); params.push(...query.patientIds) }
  const rows = database.all(`${SELECT} WHERE ${clauses.join(' AND ')}`, ...params).map(toApi)
  // Missing two or more check-ins raises a green program to amber
  for (const f of rows) if (f.missed >= 2 && f.level === 'Green') { f.level = 'Amber'; f.reason = `Missed ${f.missed} check-ins` }
  return rows.sort((a, b) => LEVEL_ORDER[b.level] - LEVEL_ORDER[a.level] || (b.lastCheckin?.createdAt || '').localeCompare(a.lastCheckin?.createdAt || ''))
}

function getRow(id) {
  const row = database.one(`${SELECT} WHERE f.id = ?`, id)
  if (!row) throw notFound('Follow-up')
  return row
}

function create(req, body) {
  const patientId = v.text(body, 'patientId', { required: true, max: 20 })
  patientService.getRow(patientId)
  const row = {
    id: nextId('followups'), patient_id: patientId, program: v.text(body, 'program', { required: true, max: 120 }),
    start_date: v.text(body, 'startDate', { max: 10 }) || dayKey(), days_total: v.number(body, 'daysTotal', { min: 1, max: 90 }) || 14,
    level: 'Green', status: 'Active', created_by: req.user.id, created_at: now(),
  }
  database.insert('followups', row)
  audit.record(req, { action: 'FOLLOWUP_CREATE', entityType: 'followup', entityId: row.id, metadata: { patientId, program: row.program } })
  notifications.sendToPatient(patientId, { title: 'Daily check-in started', body: `Please answer the daily check-in for ${row.days_total} days.`, linkPage: 'checkin', entityId: row.id })
  return toApi(getRow(row.id))
}

function submitCheckin(req, followupId, body) {
  const followup = getRow(followupId)
  if (followup.status !== 'Active') throw badRequest('This follow-up program has ended')
  const answers = {
    pain: v.number(body, 'pain', { min: 0, max: 10 }),
    bleeding: v.oneOf(body, 'bleeding', BLEEDING, { required: true }),
    fluids: v.oneOf(body, 'fluids', FLUIDS, { required: true }),
    temperature: v.number(body, 'temperature', { min: 34, max: 43 }),
    note: v.text(body, 'note', { max: 1000 }),
  }
  const { level, reasons } = assess(answers)
  const row = { id: nextId('checkins'), followup_id: followupId, patient_id: followup.patient_id, ...answers, level, reasons, submitted_by: req.user.id, created_at: now() }
  database.insert('checkins', row)
  // The program keeps the highest level until a doctor acknowledges it
  const keep = followup.acknowledged_at ? 'Green' : followup.level
  const programLevel = LEVEL_ORDER[level] >= LEVEL_ORDER[keep] ? level : keep
  database.run('UPDATE followups SET level = ?, reason = ?, acknowledged_at = NULL, acknowledged_by = NULL WHERE id = ?', programLevel, reasons.join('; ') || 'Within normal recovery', followupId)
  audit.record(req, { action: 'CHECKIN_SUBMIT', entityType: 'followup', entityId: followupId, metadata: { level } })
  if (level === 'Red') {
    notifications.send({ role: 'doctor', level: 'red', title: 'Red follow-up alert', body: `${followup.patient_name}, ${followup.program}: ${reasons.join(', ')}.`, linkPage: 'followup', entityId: followupId })
    notifications.send({ role: 'nurse', level: 'red', title: 'Red follow-up alert', body: `${followup.patient_name}, ${followup.program}: ${reasons.join(', ')}. Doctor notified.`, entityId: followupId })
  }
  return { level, reasons }
}

function acknowledge(req, id) {
  getRow(id)
  database.run('UPDATE followups SET acknowledged_by = ?, acknowledged_at = ? WHERE id = ?', req.user.fullName, now(), id)
  audit.record(req, { action: 'FOLLOWUP_ACKNOWLEDGE', entityType: 'followup', entityId: id })
  return toApi(getRow(id))
}

// Red / amber count only alerts nobody has acknowledged yet (v2.6)
function counts() {
  const all = list()
  const open = all.filter((f) => !f.acknowledgedAt)
  return {
    red: open.filter((f) => f.level === 'Red').length, amber: open.filter((f) => f.level === 'Amber').length,
    green: all.filter((f) => f.level === 'Green').length, acknowledged: all.filter((f) => f.acknowledgedAt && f.level !== 'Green').length,
  }
}

// "Urgent request" in the patient app: the patient picks a reason from
// the list (options.urgentReason) or writes it in their own words.
function urgentRequest(req, patientId, body) {
  const patient = patientService.getRow(patientId)
  const text = v.text(body, 'text', { required: true, max: 500 })
  const requestId = require('./frontDeskService').createUrgent(req, patientId, text)
  notifications.send({ role: 'receptionist', level: 'red', title: 'Urgent request from patient app', body: `${patient.full_name} (${patient.phone || patient.guardian_phone || 'no phone'}): ${text}. Book a fast-track slot.`, linkPage: 'queue', entityId: patientId })
  notifications.send({ role: 'doctor', level: 'red', title: `Urgent request: ${text.slice(0, 60)}`, body: `${patient.full_name}: ${text}`, linkPage: 'queue', entityId: patientId })
  audit.record(req, { action: 'URGENT_REQUEST', entityType: 'patient', entityId: patientId, metadata: { requestId } })
  return { sent: true, requestId }
}

module.exports = { assess, list, create, submitCheckin, acknowledge, counts, urgentRequest, BLEEDING, FLUIDS }
