// =========================================================
// summaryService.js
// Three kinds of summary, always saved as a Draft for the doctor:
//   visit    post-appointment summary (after each consultation)
//   history  medical history summary of the whole record
//   brief    short pre-visit brief for the dashboard
// With Gemma 4 configured the text is written by the AI; otherwise a
// template summary is built from the structured data and labelled
// "Template". Nothing is final until the doctor approves it.
// =========================================================
const database = require('../db/database')
const ai = require('./aiService')
const audit = require('./auditService')
const clinicalContext = require('./clinicalContext')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const v = require('../utils/validate')
const { badRequest, notFound } = require('../utils/errors')

const SYSTEM = `You write concise clinical summaries for an ENT (otolaryngology) clinic.
Use only the facts given. Never invent findings, results, doses or diagnoses. Work with whatever information is available: leave out any heading or item that has no recorded facts instead of writing "not recorded".
Write in plain English for a doctor. Format: each section starts with a line "## Heading", followed by lines starting with "- ". No other markdown, no bold, no greeting, no sign-off, no signature line.`

const INSTRUCTIONS = {
  visit: 'Write the post-appointment summary of the current visit with these headings: Presenting complaint, Key findings, Diagnosis, Treatment plan (first / second / third line), Prescriptions, Follow-up, Points to watch. Under 250 words.',
  history: 'Summarise the whole medical history for a doctor seeing this patient: Background, Allergies and medicines, ENT history and operations, Previous visits, Open issues. Under 220 words.',
  brief: 'Write a pre-visit brief in exactly four short lines starting with "Complaint:", "Last visit:", "Medicines:", "Watch:". Under 70 words.',
}

function toApi(row) {
  return row && {
    id: row.id, patientId: row.patient_id, visitId: row.visit_id, kind: row.kind, content: row.content, source: row.source,
    status: row.status, createdAt: row.created_at, approvedBy: row.approved_by, approvedAt: row.approved_at,
  }
}

// Summary built without AI from the structured record
function templateSummary(kind, context) {
  const { current, allergies, medications, plans, prescriptions, visits } = context
  const allergyText = allergies.length ? allergies.map((a) => a.substance).join(', ') : 'No known allergies'
  const medsText = medications.filter((m) => m.status === 'Continue').map((m) => m.name).join(', ') || 'None recorded'
  if (kind === 'brief') {
    const last = visits.find((x) => !current || x.id !== current.id)
    return [
      `Complaint: ${(current && current.complaint) || 'not recorded'}`,
      `Last visit: ${last ? `${last.visitDate.slice(0, 10)}, ${last.diagnosis || 'no diagnosis recorded'}` : 'first visit'}`,
      `Medicines: ${medsText}`,
      `Watch: ${allergyText}`,
    ].join('\n')
  }
  if (kind === 'history') {
    const lines = clinicalContext.sheetLines(context.history)
    return [
      '## Background', lines.length ? lines.map((l) => '- ' + l).join('\n') : '- Not recorded',
      '## Allergies and medicines', `- Allergies: ${allergyText}`, `- Medicines: ${medsText}`,
      '## Previous visits', visits.length ? visits.slice(0, 6).map((x) => `- ${x.visitDate.slice(0, 10)}: ${x.complaint || 'no complaint'} → ${x.diagnosis || 'no diagnosis'}`).join('\n') : '- None',
    ].join('\n')
  }
  if (!current) throw badRequest('A visit is required for a visit summary')
  const sheet = current.sheet || {}
  // Only sections that have information are written (nothing has to be filled in first)
  const section = (title, items) => (items.filter(Boolean).length ? ['## ' + title, ...items.filter(Boolean).map((t) => '- ' + t)] : [])
  const findings = [
    ...clinicalContext.sheetLines(sheet).filter((l) => !/^(Complaint|Duration|History of present illness|Diagnosis|Treatment|Follow up)/.test(l)),
    ...current.examFindings.map((f) => `${f.finding}${f.location ? ', ' + f.location : ''}`),
  ]
  const out = [
    ...section('Presenting complaint', [current.complaint, sheet.hpi]),
    ...section('Key findings', findings),
    ...section('Diagnosis', [current.diagnosis]),
    ...section('Treatment plan', plans.map((p) => `Line ${p.line}: ${p.plan || p.approach || ''} (${p.status})`)),
    ...section('Prescriptions', prescriptions.map((p) => `${p.drug} ${p.dose || ''} ${p.frequency || ''} ${p.duration || ''}`.replace(/\s+/g, ' ').trim())),
    ...section('Follow-up', [sheet.followUp]),
    ...section('Points to watch', [allergies.length ? `Allergies: ${allergyText}` : null]),
  ]
  return out.length ? out.join('\n') : '## Visit\n- Visit opened; no clinical details recorded yet.'
}

async function generate(req, { kind, patientId, visitId = null }) {
  if (!INSTRUCTIONS[kind]) throw badRequest('kind must be visit, history or brief')
  const context = clinicalContext.build(patientId, visitId)
  let content
  let source
  if (ai.isEnabled()) {
    const result = await ai.complete({ system: SYSTEM, content: `${INSTRUCTIONS[kind]}\n\n<record>\n${context.text}\n</record>`, maxTokens: 2000 })
    content = result.text
    source = `AI: ${result.model}`
  } else {
    content = templateSummary(kind, context)
    source = 'Template (AI not configured)'
  }
  const row = {
    id: nextId('summaries'), patient_id: patientId, visit_id: visitId, kind, content, source, status: 'Draft', created_by: req.user.id, created_at: now(),
  }
  database.insert('summaries', row)
  audit.record(req, { action: 'SUMMARY_GENERATE', entityType: 'summary', entityId: row.id, metadata: { kind, patientId, visitId, source } })
  return toApi(row)
}

function getRow(id) {
  const row = database.one('SELECT * FROM summaries WHERE id = ?', id)
  if (!row) throw notFound('Summary')
  return row
}

// The doctor can correct the draft before approving it
function edit(req, id, body) {
  const row = getRow(id)
  if (row.status === 'Approved') throw badRequest('An approved summary cannot be edited; generate a new one')
  const content = v.text(body, 'content', { required: true, max: 20000 })
  database.update('summaries', id, { content })
  audit.record(req, { action: 'SUMMARY_EDIT', entityType: 'summary', entityId: id })
  return toApi(getRow(id))
}

function approve(req, id) {
  const row = getRow(id)
  if (row.status === 'Approved') return toApi(row)
  database.update('summaries', id, { status: 'Approved', approved_by: req.user.id, approved_at: now() })
  audit.record(req, { action: 'SUMMARY_APPROVE', entityType: 'summary', entityId: id, metadata: { kind: row.kind } })
  return toApi(getRow(id))
}

function list({ patientId, visitId, kind, status }) {
  const clauses = ['patient_id = ?']
  const params = [patientId]
  if (visitId) { clauses.push('visit_id = ?'); params.push(visitId) }
  if (kind) { clauses.push('kind = ?'); params.push(kind) }
  if (status) { clauses.push('status = ?'); params.push(status) }
  return database.all(`SELECT * FROM summaries WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC LIMIT 50`, ...params).map(toApi)
}

module.exports = { generate, edit, approve, list, templateSummary }
