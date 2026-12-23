// =========================================================
// clinicalContext.js
// Builds a de-identified text picture of a patient (and optionally one
// visit) for the AI and for template summaries. No name, phone, national
// id or address is included: only age, sex and clinical data.
// =========================================================
const database = require('../db/database')
const patientService = require('./patientService')
const visitService = require('./visitService')
const { FIELD_INDEX } = require('../reference/sheetSchema')
const { ageFrom } = require('../utils/dates')

// Turns a saved sheet object into "Label: value" lines
function sheetLines(sheet) {
  const lines = []
  for (const [key, value] of Object.entries(sheet || {})) {
    const field = FIELD_INDEX[key]
    if (!field || ['tele', 'residence'].includes(key)) continue
    let text
    if (field.kind === 'sides') {
      const side = (s) => (Array.isArray(s) ? s.join(', ') : s)
      text = [value.right && `Rt ${side(value.right)}`, value.left && `Lt ${side(value.left)}`].filter(Boolean).join('; ')
    } else text = Array.isArray(value) ? value.join(', ') : String(value)
    if (text) lines.push(`${field.label}: ${text}`)
  }
  return lines
}

function build(patientId, visitId = null) {
  const patient = patientService.getRow(patientId)
  const history = patientService.getHistory(patientId).data
  const allergies = patientService.listAllergies(patientId)
  const medications = patientService.listMedications(patientId)
  const visits = visitService.listForPatient(patientId)
  const current = visitId ? visitService.getById(visitId) : null
  const plans = visitId ? visitService.listPlans(visitId) : []
  const audiogram = database.one('SELECT * FROM audiograms WHERE patient_id = ? ORDER BY test_date DESC LIMIT 1', patientId)
  const prescriptions = database.all(
    `SELECT i.drug, i.dose, i.frequency, i.duration, r.issued_at FROM prescription_items i JOIN prescriptions r ON r.id = i.prescription_id
      WHERE r.patient_id = ? ${visitId ? 'AND r.visit_id = ?' : ''} ORDER BY r.issued_at DESC LIMIT 20`,
    ...(visitId ? [patientId, visitId] : [patientId]),
  )

  const parts = []
  parts.push(`Patient: ${ageFrom(patient.date_of_birth) ?? 'unknown'} years, ${patient.sex || 'sex not recorded'}${patient.is_child ? ', child' : ''}${patient.weight_kg ? `, weight ${patient.weight_kg} kg` : ''}.`)
  parts.push(`Allergies: ${allergies.length ? allergies.map((a) => `${a.substance} (${a.reaction || 'reaction not recorded'})`).join('; ') : 'none recorded'}.`)
  parts.push(`Current medications: ${medications.filter((m) => m.status === 'Continue').map((m) => `${m.name} ${m.dose || ''}`.trim()).join('; ') || 'none recorded'}.`)
  const historyLines = sheetLines(history)
  if (historyLines.length) parts.push('Medical history:\n' + historyLines.map((l) => '- ' + l).join('\n'))
  if (audiogram) {
    parts.push(`Latest audiogram ${audiogram.test_date}: right ${audiogram.right_db} dB, left ${audiogram.left_db} dB at ${audiogram.frequencies} Hz.`)
  }
  const earlier = visits.filter((v) => v.id !== visitId).slice(0, 5)
  if (earlier.length) {
    parts.push('Previous visits:\n' + earlier.map((v) => `- ${v.visitDate.slice(0, 10)}: ${v.complaint || 'no complaint recorded'}; diagnosis: ${v.diagnosis || 'not recorded'}`).join('\n'))
  }
  if (current) {
    parts.push(`Current visit (${current.visitDate.slice(0, 10)}, visit number ${current.visitNumber}):`)
    const lines = sheetLines(current.sheet)
    if (lines.length) parts.push(lines.map((l) => '- ' + l).join('\n'))
    const noteLines = Object.entries(current.note || {}).filter(([, t]) => t).map(([k, t]) => `- ${k}: ${t}`)
    if (noteLines.length) parts.push('Structured note:\n' + noteLines.join('\n'))
    if (current.examFindings.length) parts.push('Marked findings:\n' + current.examFindings.map((f) => `- ${f.finding}${f.location ? ', ' + f.location : ''}${f.comment ? ': ' + f.comment : ''}`).join('\n'))
    const vitals = Object.entries(current.vitals || {}).map(([k, val]) => `${k} ${val}`).join(', ')
    if (vitals) parts.push('Vitals: ' + vitals)
    if (plans.length) parts.push('Treatment plan:\n' + plans.map((p) => `- Line ${p.line} (${p.approach || 'approach not set'}, ${p.status}): ${p.plan || ''}${p.switchIf ? ` [switch if: ${p.switchIf}]` : ''}`).join('\n'))
  }
  if (prescriptions.length) parts.push('Prescribed:\n' + prescriptions.map((p) => `- ${p.drug} ${p.dose || ''} ${p.frequency || ''} ${p.duration || ''}`.replace(/\s+/g, ' ').trim()).join('\n'))

  // v2.7: latest lab results (date and fixed unit)
  const labLines = require('./labService').contextLines(patientId)
  if (labLines.length) parts.push('Lab results (latest of each test):\n' + labLines.join('\n'))
  return { text: parts.join('\n\n'), patient, history, allergies, medications, visits, current, plans, prescriptions }
}

module.exports = { build, sheetLines }
