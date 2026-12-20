// =========================================================
// notificationService.js
// In-app notifications. A notification goes to one user (userId) or to
// everyone with a role (role). Each user marks their own copy as read.
// Red notifications pop up as red alerts in the frontend.
// =========================================================
const database = require('../db/database')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const v = require('../utils/validate')

function send({ userId = null, role = null, title, body = null, level = 'info', linkPage = null, entityId = null }) {
  const row = { id: nextId('notifications'), user_id: userId, role, title, body, level, link_page: linkPage, entity_id: entityId, created_at: now() }
  database.insert('notifications', row)
  return row
}

// Notifies every account linked to a patient record (the patient or parent)
function sendToPatient(patientId, message) {
  const users = database.all('SELECT user_id FROM patient_access WHERE patient_id = ?', patientId)
  for (const { user_id: userId } of users) send({ ...message, userId })
}

function listFor(user, { unreadOnly = false, limit = 50 } = {}) {
  const rows = database.all(
    `SELECT n.*, r.read_at FROM notifications n
       LEFT JOIN notification_reads r ON r.notification_id = n.id AND r.user_id = ?
      WHERE (n.user_id = ? OR (n.user_id IS NULL AND n.role = ?))
        AND n.created_at >= (SELECT created_at FROM users WHERE id = ?)
        ${unreadOnly ? 'AND r.read_at IS NULL' : ''}
      ORDER BY n.created_at DESC LIMIT ?`,
    user.id, user.id, user.role, user.id, limit,
  )
  return rows.map((n) => ({
    id: n.id, title: n.title, body: n.body, level: n.level, page: n.link_page, entityId: n.entity_id, createdAt: n.created_at, read: Boolean(n.read_at),
  }))
}

function markRead(user, ids) {
  const visible = new Set(listFor(user, { limit: 500 }).map((n) => n.id))
  for (const id of ids) {
    if (visible.has(id)) database.run('INSERT OR IGNORE INTO notification_reads (notification_id, user_id, read_at) VALUES (?, ?, ?)', id, user.id, now())
  }
}

// ---------- v2.6: alert states per user ----------
// Which alerts a user has seen or acknowledged, kept on the server so an
// acknowledged alert stays gone after a refresh and on every device.
function alertStates(userId) {
  const rows = database.all('SELECT alert_id, state FROM alert_states WHERE user_id = ? ORDER BY updated_at DESC LIMIT 2000', userId)
  return { seen: rows.filter((r) => r.state === 'seen').map((r) => r.alert_id), dismissed: rows.filter((r) => r.state === 'dismissed').map((r) => r.alert_id) }
}

function setAlertStates(req, body) {
  const state = v.oneOf(body, 'state', ['seen', 'dismissed'], { required: true })
  const ids = v.list(body, 'ids', { required: true, max: 200 }).map((id) => String(id).slice(0, 120)).filter(Boolean)
  for (const id of ids) {
    // "dismissed" is never turned back into "seen"
    database.run(
      `INSERT INTO alert_states (user_id, alert_id, state, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, alert_id) DO UPDATE SET state = CASE WHEN alert_states.state = 'dismissed' THEN 'dismissed' ELSE excluded.state END, updated_at = excluded.updated_at`,
      req.user.id, id, state, now(),
    )
  }
  return { saved: ids.length }
}

module.exports = { send, sendToPatient, listFor, markRead, alertStates, setAlertStates }
