// =========================================================
// transcriptionService.js
// Consultation transcripts. Speech is turned into text IN THE BROWSER
// (Web Speech API, Chrome / Edge); no audio is uploaded or stored.
// The browser sends the recognised text here, where it is saved as a
// Draft. The doctor reviews and edits it before anything is copied into
// the note; the first (raw) text and the edited text are both kept.
// =========================================================
const database = require('../db/database')
const audit = require('./auditService')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const v = require('../utils/validate')
const { notFound } = require('../utils/errors')

const PROVIDER = 'Browser speech recognition (Web Speech API)'

function toApi(row) {
  return row && {
    id: row.id, visitId: row.visit_id, patientId: row.patient_id, provider: row.provider, language: row.language,
    rawText: row.raw_text, text: row.text, status: row.status, durationS: row.duration_s, createdAt: row.created_at, updatedAt: row.updated_at,
  }
}

// Saves text recognised by the browser as a new draft transcript
function create(req, body) {
  const text = v.text(body, 'text', { required: true, max: 50000 })
  const row = {
    id: nextId('transcripts'), visit_id: v.text(body, 'visitId', { max: 20 }), patient_id: v.text(body, 'patientId', { max: 20 }),
    provider: PROVIDER, model: null, language: v.text(body, 'language', { max: 10 }),
    raw_text: text, text, status: 'Draft', duration_s: v.number(body, 'durationS', { min: 0, max: 86400 }),
    created_by: req.user.id, created_at: now(), updated_at: now(),
  }
  database.insert('transcripts', row)
  audit.record(req, { action: 'TRANSCRIPTION_CREATE', entityType: 'transcript', entityId: row.id, metadata: { visitId: row.visit_id, language: row.language, seconds: row.duration_s } })
  return toApi(row)
}

function edit(req, id, body) {
  const row = database.one('SELECT * FROM transcripts WHERE id = ?', id)
  if (!row) throw notFound('Transcript')
  const text = v.text(body, 'text', { required: true, max: 50000 })
  const status = v.oneOf(body, 'status', ['Draft', 'Reviewed']) || row.status
  database.update('transcripts', id, { text, status, updated_at: now() })
  audit.record(req, { action: 'TRANSCRIPTION_EDIT', entityType: 'transcript', entityId: id, metadata: { status, edited: text !== row.raw_text } })
  return toApi(database.one('SELECT * FROM transcripts WHERE id = ?', id))
}

function listForVisit(visitId) {
  return database.all('SELECT * FROM transcripts WHERE visit_id = ? ORDER BY created_at DESC', visitId).map(toApi)
}

module.exports = { create, edit, listForVisit, PROVIDER }
