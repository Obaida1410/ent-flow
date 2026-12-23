// =========================================================
// auditService.js
// Writes audit events. Only the backend creates them; the table is
// append-only (database triggers refuse UPDATE and DELETE).
//
// Rules:
// - Passwords, tokens and hashes are stripped from metadata.
// - Clinical records only log WHICH fields changed, never their
//   medical content, so the audit log is not a second medical record.
// - A failure to write an audit event is reported on the console but
//   never blocks the clinical workflow.
// =========================================================
const database = require('../db/database')
const { uuid } = require('../utils/ids')
const { now } = require('../utils/dates')

const SECRET_KEYS = /pass(word)?|token|secret|hash|authorization|cookie|api.?key/i

// Action -> category, used for filtering on the Audit Logs page
const CATEGORIES = {
  auth: ['LOGIN_SUCCESS', 'LOGIN_FAILURE', 'LOGOUT', 'TOKEN_REFRESH_FAILURE', 'PASSWORD_CHANGE', 'PASSWORD_RESET', 'ACCOUNT_LOCKED', 'ACCESS_DENIED', 'PATIENT_SELF_REGISTER'],
  patient: ['PATIENT_CREATE', 'PATIENT_UPDATE', 'PATIENT_ARCHIVE', 'PATIENT_VIEW', 'HISTORY_UPDATE', 'ALLERGY_ADD', 'ALLERGY_REMOVE', 'MEDICATION_ADD', 'MEDICATION_UPDATE', 'INTAKE_SUBMIT', 'INTAKE_CONFIRM'],
  clinical: [
    'VISIT_CREATE', 'VISIT_UPDATE', 'VISIT_COMPLETE', 'DIAGNOSIS_UPDATE', 'TREATMENT_PLAN_UPDATE',
    'PRESCRIPTION_CREATE', 'PRESCRIPTION_UPDATE', 'DOCUMENT_UPLOAD', 'DOCUMENT_DELETE', 'OCR_PROCESS', 'OSR_PROCESS', 'OCR_REVIEW',
    'TRANSCRIPTION_CREATE', 'TRANSCRIPTION_EDIT', 'AI_SUGGESTION_GENERATE', 'AI_SUGGESTION_ACCEPT', 'AI_SUGGESTION_REJECT',
    'SUMMARY_GENERATE', 'SUMMARY_APPROVE', 'SUMMARY_EDIT', 'AUDIOGRAM_CREATE', 'REFERRAL_CREATE', 'REFERRAL_UPDATE',
    'FOLLOWUP_CREATE', 'FOLLOWUP_ACKNOWLEDGE', 'CHECKIN_SUBMIT', 'SURGERY_PREP_CREATE', 'SURGERY_PREP_UPDATE', 'URGENT_REQUEST',
    'AI_CONSENT', 'AI_CONSENT_WITHDRAWN', 'LAB_RESULT_ADD', 'LAB_RESULT_DELETE', 'RECORD_EXPORT',
    'PRESCRIPTION_SENT', 'PRESCRIPTION_DISPENSED', 'PHARMACY_ORDER_UPDATE', 'PHARMACY_ORDER_CANCEL', 'DRUG_PHOTO_SET', 'DRUG_PHOTO_DELETE',
  ],
  appointment: ['APPOINTMENT_CREATE', 'APPOINTMENT_RESCHEDULE', 'APPOINTMENT_CANCEL', 'APPOINTMENT_STATUS', 'INVOICE_CREATE', 'INVOICE_PAID'],
  admin: ['USER_CREATE', 'USER_UPDATE', 'ROLE_CHANGE', 'ACCOUNT_ACTIVATE', 'ACCOUNT_DEACTIVATE', 'PERMISSION_DENIED_SELF_ELEVATION', 'SETTINGS_CHANGE', 'AUDIT_EXPORT'],
}

function categoryOf(action) {
  for (const [category, actions] of Object.entries(CATEGORIES)) if (actions.includes(action)) return category
  return 'other'
}

// Removes secrets anywhere inside the metadata object
function scrub(value, depth = 0) {
  if (depth > 6 || value === null || value === undefined) return value
  if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1))
  if (typeof value === 'object') {
    const out = {}
    for (const [key, v] of Object.entries(value)) out[key] = SECRET_KEYS.test(key) ? '[removed]' : scrub(v, depth + 1)
    return out
  }
  if (typeof value === 'string' && value.length > 300) return value.slice(0, 300) + '…'
  return value
}

// Lists the keys whose values differ between two objects
function changedFields(before = {}, after = {}) {
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})])
  return [...keys].filter((k) => JSON.stringify((before || {})[k]) !== JSON.stringify((after || {})[k]))
}

/**
 * Records one audit event.
 * @param {object} req  the Express request (for user, request id, ip); may be null for system events
 * @param {object} event { action, entityType, entityId, result, description, metadata, actor }
 */
function record(req, event) {
  const actor = event.actor || (req && req.user) || null
  const row = {
    event_id: uuid(),
    occurred_at: now(),
    user_id: actor ? actor.id : null,
    username: actor ? actor.username : event.username || null,
    user_role: actor ? actor.role : null,
    action: event.action,
    category: categoryOf(event.action),
    entity_type: event.entityType || null,
    entity_id: event.entityId || null,
    result: event.result || 'Success',
    description: event.description || null,
    metadata: event.metadata ? JSON.stringify(scrub(event.metadata)) : null,
    request_id: req ? req.requestId || null : null,
    ip_address: req ? req.ip || null : null,
  }
  try {
    database.insert('audit_log', row)
  } catch (error) {
    console.error('[audit] could not write event', event.action, error.message)
  }
  return row
}

const FILTERS = {
  username: (v) => ['username LIKE ?', `%${v}%`],
  role: (v) => ['user_role = ?', v],
  action: (v) => ['action = ?', v],
  category: (v) => ['category = ?', v],
  entityType: (v) => ['entity_type = ?', v],
  entityId: (v) => ['entity_id = ?', v],
  result: (v) => ['result = ?', v],
  from: (v) => ['occurred_at >= ?', new Date(v).toISOString()],
  to: (v) => ['occurred_at <= ?', new Date(new Date(v).getTime() + (v.length === 10 ? 86399999 : 0)).toISOString()],
}

function buildWhere(query) {
  const clauses = []
  const params = []
  for (const [key, build] of Object.entries(FILTERS)) {
    if (query[key]) {
      const [clause, param] = build(String(query[key]))
      clauses.push(clause)
      params.push(param)
    }
  }
  return { where: clauses.length ? 'WHERE ' + clauses.join(' AND ') : '', params }
}

function list(query = {}) {
  const page = Math.max(1, Number(query.page) || 1)
  const pageSize = Math.min(200, Math.max(5, Number(query.pageSize) || 25))
  const { where, params } = buildWhere(query)
  const total = database.one(`SELECT COUNT(*) AS n FROM audit_log ${where}`, ...params).n
  const rows = database.all(`SELECT * FROM audit_log ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, pageSize, (page - 1) * pageSize)
  return { page, pageSize, total, items: rows.map(format) }
}

function getById(eventId) {
  const row = database.one('SELECT * FROM audit_log WHERE event_id = ?', eventId)
  return row ? format(row) : null
}

function format(row) {
  return { ...row, metadata: database.parseJson(row.metadata, null) }
}

// All matching rows (capped) as CSV text, for the export button
function toCsv(query = {}) {
  const { where, params } = buildWhere(query)
  const rows = database.all(`SELECT * FROM audit_log ${where} ORDER BY id DESC LIMIT 50000`, ...params)
  const columns = ['event_id', 'occurred_at', 'username', 'user_role', 'action', 'category', 'entity_type', 'entity_id', 'result', 'description', 'request_id', 'ip_address', 'metadata']
  const escape = (v) => {
    if (v === null || v === undefined) return ''
    const s = String(v)
    // Prefix formula-looking cells so spreadsheets do not execute them
    const safe = /^[=+\-@]/.test(s) ? "'" + s : s
    return /[",\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe
  }
  return [columns.join(','), ...rows.map((r) => columns.map((c) => escape(r[c])).join(','))].join('\n')
}

const actionList = () => Object.values(CATEGORIES).flat().sort()

module.exports = { record, list, getById, toCsv, changedFields, actionList, CATEGORIES }
