// =========================================================
// notificationService.js
// In-app notifications. A notification goes to one user (userId) or to
// everyone with a role (role). Each user marks their own copy as read.
// Red notifications pop up as red alerts in the frontend.
// =========================================================
const database = require('../db/database')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')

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

module.exports = { send, sendToPatient, listFor, markRead }
