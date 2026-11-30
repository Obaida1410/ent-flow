// =========================================================
// documentService.js
// Uploaded files (scans, endoscopy pictures, reports). Files are saved
// in backend/uploads with random names; the original name is only kept
// in the database. Deleting marks the record deleted and removes the
// file from disk.
// =========================================================
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const config = require('../config')
const database = require('../db/database')
const audit = require('./auditService')
const ocr = require('./ocrService')
const patientService = require('./patientService')
const { OPTIONS } = require('../reference/options')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, notFound } = require('../utils/errors')

const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' }

function toApi(row) {
  return row && {
    id: row.id, patientId: row.patient_id, visitId: row.visit_id, docType: row.doc_type, label: row.label, originalName: row.original_name,
    mimeType: row.mime_type, sizeBytes: row.size_bytes, ocrMode: row.ocr_mode, ocrEngine: row.ocr_engine, ocrText: row.ocr_text,
    ocrConfidence: row.ocr_confidence, extracted: database.parseJson(row.extracted, null), reviewStatus: row.review_status,
    uploadedBy: row.uploaded_by_name || row.uploaded_by, createdAt: row.created_at, url: `/api/documents/${row.id}/file`,
  }
}

const SELECT = 'SELECT d.*, u.full_name AS uploaded_by_name FROM documents d LEFT JOIN users u ON u.id = d.uploaded_by'

function getRow(id) {
  const row = database.one(`${SELECT} WHERE d.id = ? AND d.deleted_at IS NULL`, id)
  if (!row) throw notFound('Document')
  return row
}

const getById = (id) => toApi(getRow(id))

function list(query = {}) {
  const clauses = ['d.deleted_at IS NULL']
  const params = []
  if (query.patientId) { clauses.push('d.patient_id = ?'); params.push(query.patientId) }
  if (query.visitId) { clauses.push('d.visit_id = ?'); params.push(query.visitId) }
  if (query.docType) { clauses.push('d.doc_type = ?'); params.push(query.docType) }
  if (query.reviewStatus) { clauses.push('d.review_status = ?'); params.push(query.reviewStatus) }
  return database.all(`${SELECT} WHERE ${clauses.join(' AND ')} ORDER BY d.created_at DESC LIMIT 200`, ...params).map(toApi)
}

function save(req, file, body) {
  if (!file) throw badRequest('Choose a file to upload')
  const extension = ALLOWED[file.mimetype]
  if (!extension) throw badRequest('Only JPG, PNG, WEBP images and PDF files are accepted')
  const patientId = v.text(body, 'patientId', { max: 20 })
  if (patientId) patientService.getRow(patientId)
  fs.mkdirSync(config.paths.uploads, { recursive: true })
  const storedName = crypto.randomBytes(16).toString('hex') + extension
  fs.writeFileSync(path.join(config.paths.uploads, storedName), file.buffer)
  const row = {
    id: nextId('documents'), patient_id: patientId, visit_id: v.text(body, 'visitId', { max: 20 }),
    doc_type: v.text(body, 'docType', { max: 60 }) || 'Other', label: v.text(body, 'label', { max: 120 }),
    original_name: path.basename(file.originalname || 'upload').slice(0, 200), stored_name: storedName, mime_type: file.mimetype, size_bytes: file.size,
    review_status: 'Not processed', uploaded_by: req.user.id, created_at: now(),
  }
  database.insert('documents', row)
  audit.record(req, { action: 'DOCUMENT_UPLOAD', entityType: 'document', entityId: row.id, metadata: { patientId, docType: row.doc_type, sizeBytes: row.size_bytes } })
  return getById(row.id)
}

function filePath(row) {
  return path.join(config.paths.uploads, path.basename(row.stored_name))
}

// Runs OCR (printed) or OSR (handwriting) and stores the suggested fields
async function processDocument(req, id, mode = 'ocr') {
  if (!['ocr', 'osr'].includes(mode)) throw badRequest('mode must be ocr or osr')
  const row = getRow(id)
  let result
  try {
    result = await ocr.read(filePath(row), row.mime_type, mode)
  } catch (error) {
    audit.record(req, { action: mode === 'osr' ? 'OSR_PROCESS' : 'OCR_PROCESS', result: 'Failure', entityType: 'document', entityId: id, description: error.message.slice(0, 200) })
    throw error
  }
  const extracted = { ...ocr.extractFields(row.doc_type, result.text, result.confidence), warning: result.warning }
  database.update('documents', id, {
    ocr_mode: mode, ocr_engine: result.engine, ocr_text: result.text, ocr_confidence: result.confidence, extracted, review_status: 'Needs review',
  })
  audit.record(req, { action: mode === 'osr' ? 'OSR_PROCESS' : 'OCR_PROCESS', entityType: 'document', entityId: id, metadata: { engine: result.engine, confidence: result.confidence, fields: extracted.fields.length } })
  return getById(id)
}

// A person accepts / rejects each field. Accepted medicine fields can be
// added to the patient's medication list as "assistant-entered, source: scan".
function review(req, id, body) {
  const row = getRow(id)
  const fields = v.list(body, 'fields', { required: true, max: 30 }).map((f) => ({
    name: String(f.name || '').slice(0, 60), value: String(f.value || '').slice(0, 300), confidence: Number(f.confidence) || 0,
    decision: ['accepted', 'rejected'].includes(f.decision) ? f.decision : null,
  }))
  const extracted = { ...(database.parseJson(row.extracted, {}) || {}), fields, chosenMatch: v.text(body, 'chosenMatch', { max: 200 }) }
  const status = fields.every((f) => f.decision) ? 'Reviewed' : 'Needs review'
  database.update('documents', id, { extracted, review_status: status })

  let medicationAdded = false
  if (body.addToMedications && row.patient_id && row.doc_type === 'Medicine box') {
    const accepted = Object.fromEntries(fields.filter((f) => f.decision === 'accepted').map((f) => [f.name, f.value]))
    const name = extracted.chosenMatch || [accepted.Generic || accepted.Brand, accepted.Strength, accepted.Form].filter(Boolean).join(' ')
    const known = patientService.listMedications(row.patient_id).some((m) => m.name.toLowerCase() === name.toLowerCase() && m.status === 'Continue')
    if (name && !known) {
      patientService.addMedication(req, row.patient_id, { name, status: 'Continue' }, 'Scan (assistant-entered)')
      medicationAdded = true
    }
  }
  audit.record(req, { action: 'OCR_REVIEW', entityType: 'document', entityId: id, metadata: { accepted: fields.filter((f) => f.decision === 'accepted').length, rejected: fields.filter((f) => f.decision === 'rejected').length, medicationAdded } })
  return { document: getById(id), medicationAdded }
}

function remove(req, id) {
  const row = getRow(id)
  database.update('documents', id, { deleted_at: now() })
  fs.rm(filePath(row), { force: true }, () => {})
  audit.record(req, { action: 'DOCUMENT_DELETE', entityType: 'document', entityId: id, metadata: { patientId: row.patient_id } })
}

const DOC_TYPES = OPTIONS.documentType

module.exports = { save, list, getById, getRow, filePath, processDocument, review, remove, DOC_TYPES }
