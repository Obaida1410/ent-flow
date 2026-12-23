// =========================================================
// consentService.js  (v2.7, doctor's request)
// A doctor agrees once before the AI part of decision support runs.
// The text says exactly what is sent to the AI and how patient data is
// protected. A new VERSION makes every doctor agree again.
// =========================================================
const database = require('../db/database')
const audit = require('./auditService')
const ai = require('./aiService')
const { now } = require('../utils/dates')

const VERSION = '2026-12'

// What the doctor reads before agreeing. Every line matches the code.
const TEXT = {
  title: 'Use of AI in decision support',
  model: 'Google Gemini API (main model and a Gemma backup model), called from the clinic server',
  sent: [
    'Only de-identified clinical text is sent: age, sex, complaint, history, examination findings, allergies, medications and the current note.',
    'Never sent: name, phone number, national ID, address or file number.',
  ],
  use: [
    'The AI only suggests diagnosis candidates (ICD-11) with a short reason. It never saves anything by itself.',
    'Every suggestion waits for your decision (accept or reject), and the decision is written to the audit log.',
    'The rule-based safety checks (allergies, red flags, guideline templates) run without the AI.',
  ],
  security: [
    'Sign-in with personal accounts; passwords are stored as bcrypt hashes and accounts lock after 5 wrong passwords.',
    'Short-lived sign-in tokens (JWT) and role-based permissions: each role only reaches what it needs.',
    'Patients only reach their own records; every opening of a full record is audited.',
    'Append-only audit log of who did what and when (cannot be edited or deleted).',
    'All traffic uses HTTPS; the database is kept on the clinic server\'s private disk, not in the browser.',
  ],
}

function hasConsent(userId) {
  return Boolean(database.one('SELECT 1 AS ok FROM ai_consents WHERE user_id = ? AND version = ?', userId, VERSION))
}

function status(userId) {
  const row = database.one('SELECT accepted_at FROM ai_consents WHERE user_id = ? AND version = ?', userId, VERSION)
  return { version: VERSION, accepted: Boolean(row), acceptedAt: row ? row.accepted_at : null, aiEnabled: ai.isEnabled(), text: TEXT }
}

function accept(req) {
  database.run('INSERT OR IGNORE INTO ai_consents (user_id, version, accepted_at) VALUES (?, ?, ?)', req.user.id, VERSION, now())
  audit.record(req, { action: 'AI_CONSENT', entityType: 'user', entityId: req.user.id, metadata: { version: VERSION } })
  return status(req.user.id)
}

function withdraw(req) {
  database.run('DELETE FROM ai_consents WHERE user_id = ?', req.user.id)
  audit.record(req, { action: 'AI_CONSENT_WITHDRAWN', entityType: 'user', entityId: req.user.id, metadata: { version: VERSION } })
  return status(req.user.id)
}

module.exports = { VERSION, TEXT, hasConsent, status, accept, withdraw }
