// =========================================================
// decisionSupportService.js
// Clinical decision support for one visit. It only SUGGESTS: each
// suggestion is Pending until the doctor accepts or rejects it, and
// both decisions are written to the audit log.
//
// Two sources:
//   Rules  red flags, allergy alerts, missing tests and guideline
//          treatment templates. Always available, each cites a source.
//   AI     diagnosis candidates from Gemma 4 (only if configured).
// =========================================================
const database = require('../db/database')
const ai = require('./aiService')
const audit = require('./auditService')
const clinicalContext = require('./clinicalContext')
const visitService = require('./visitService')
const treatmentTemplates = require('../reference/treatmentTemplates')
const { REFERENCES } = require('../reference/clinicalReferences')
const { DIAGNOSES } = require('../reference/catalog')
const { nextId } = require('../utils/ids')
const { now } = require('../utils/dates')
const { badRequest, notFound } = require('../utils/errors')

const refLabel = (id) => (REFERENCES[id] ? `${REFERENCES[id].authors.split(',')[0]} et al., ${REFERENCES[id].year} (${id})` : id)

// Symptom patterns -> a diagnosis worth considering (names match catalog.js).
// They only suggest; the doctor confirms. Several can match at once.
const CONSIDER = [
  { test: (t) => /discharge|otorrh/.test(t) && /pain|otalgia|itch|tragus|canal/.test(t), dx: 'Acute otitis externa', why: 'ear pain or itch with discharge' },
  { test: (t) => /otalgia|ear ?ache|ear pain/.test(t) && /fever|cold|upper respiratory|bulging|red tm|child/.test(t), dx: 'Acute suppurative otitis media', why: 'ear pain with fever or a recent cold' },
  { test: (t) => /fullness|muffled|blocked ear|retracted|fluid|effusion|type b/.test(t) && !/discharge/.test(t), dx: 'Otitis media with effusion (nonsuppurative otitis media)', why: 'ear fullness or muffled hearing without discharge' },
  { test: (t) => /wax|cerumen/.test(t), dx: 'Impacted cerumen', why: 'wax recorded' },
  { test: (t) => /sudden/.test(t) && /hearing|deaf/.test(t), dx: 'Sudden idiopathic hearing loss', why: 'sudden hearing loss' },
  { test: (t) => /vertigo|dizz|spinning/.test(t) && /turn|position|lying|roll|bed|head movement|dix/.test(t), dx: 'Benign paroxysmal positional vertigo', why: 'short vertigo triggered by head position' },
  { test: (t) => /vertigo|dizz/.test(t) && /tinnitus|fullness/.test(t) && /hearing/.test(t), dx: "Ménière's disease", why: 'vertigo with tinnitus, fullness and hearing change' },
  { test: (t) => /tinnitus|ringing|buzzing/.test(t), dx: 'Tinnitus', why: 'tinnitus reported' },
  { test: (t) => /sneez/.test(t) && /itch|watery|rhinorr|block|obstruct|congest/.test(t), dx: 'Allergic rhinitis', why: 'sneezing with itch, watery or blocked nose' },
  { test: (t) => /facial pain|facial pressure|sinus|purulent|green|yellow (nasal|discharge)|post-?nasal/.test(t) && /nasal|nose|congest|obstruct|discharge/.test(t), dx: 'Acute sinusitis', why: 'nasal symptoms with facial pain or purulent discharge' },
  { test: (t) => /nose ?bleed|epistaxis/.test(t), dx: 'Epistaxis', why: 'nosebleed reported' },
  { test: (t) => /deviat|septum/.test(t) && /obstruct|block|congest/.test(t), dx: 'Deviated nasal septum', why: 'septal deviation with nasal obstruction' },
  { test: (t) => /sore throat|odynophag|tonsil|throat pain/.test(t) && !/peritonsillar|trismus|hot potato/.test(t), dx: 'Acute tonsillitis', why: 'sore throat or tonsil findings' },
  { test: (t) => /trismus|hot potato|uvula deviat|peritonsillar/.test(t), dx: 'Peritonsillar abscess', why: 'trismus, muffled voice or uvula deviation' },
  { test: (t) => /hoarse|dysphon|voice change/.test(t), dx: 'Dysphonia', why: 'hoarseness or voice change' },
  { test: (t) => /snor|apn(o)?ea|stops breathing/.test(t), dx: 'Obstructive sleep apnoea', why: 'snoring or breathing pauses in sleep' },
  { test: (t) => /heartburn|reflux|globus|acid/.test(t), dx: 'Gastro-oesophageal reflux disease', why: 'reflux symptoms' },
  { test: (t) => /foreign body/.test(t) && /ear/.test(t), dx: 'Foreign body in ear', why: 'foreign body in the ear' },
  { test: (t) => /foreign body/.test(t) && /nose|nasal/.test(t), dx: 'Foreign body in nostril', why: 'foreign body in the nose' },
]

function considerDiagnoses(text) {
  if (!text.replace(/[\s{}":,]/g, '')) return []
  return CONSIDER.filter((c) => c.test(text)).slice(0, 3).map((c) => {
    const entry = DIAGNOSES.find((d) => d.name === c.dx)
    return { label: entry ? entry.label : c.dx, why: c.why }
  })
}

// Each rule looks at the context and returns suggestions (or nothing)
function ruleSuggestions(context) {
  const out = []
  const { current, allergies } = context
  const sheet = (current && current.sheet) || {}
  const findings = (current && current.examFindings) || []
  const text = [current && current.complaint, sheet.hpi, ...(sheet.complaint || []), ...Object.values((current && current.note) || {}), ...findings.map((f) => `${f.finding} ${f.location || ''} ${f.comment || ''}`)].join(' ').toLowerCase()
  const add = (kind, title, detail, ref) => out.push({ kind, title, detail: ref ? `${detail} Source: ${refLabel(ref)}` : detail, source: 'Rule' })

  for (const allergy of allergies) {
    if (/penicillin|amoxicillin/i.test(allergy.substance)) add('alert', `Penicillin allergy: avoid amoxicillin and co-amoxiclav`, `${allergy.substance}: ${allergy.reaction || 'reaction not recorded'}. Use a non-penicillin alternative; cephalosporins with caution.`)
    else add('alert', `Allergy: ${allergy.substance}`, allergy.reaction || 'Reaction not recorded')
  }
  if (/sudden/.test(text) && /hearing/.test(text)) add('red-flag', 'Possible sudden sensorineural hearing loss', 'Confirm with audiometry today; steroid treatment is most useful within 2 weeks of onset.', 'aao-ssnhl-2019')
  if (/hoarse|dysphonia/.test(text) && /(4|four|5|6|8) weeks|month/.test(text)) add('red-flag', 'Hoarseness for 4 weeks or more', 'Laryngoscopy is recommended when hoarseness persists beyond 4 weeks or a serious cause is suspected.', 'aao-dysphonia-2018')
  if ((sheet.neckSwelling || []).some((s) => /hard|fixed/i.test(s))) add('red-flag', 'Hard or fixed neck swelling', 'Consider malignancy work-up: ultrasound and fine-needle aspiration.')
  const facial = sheet.facialPalsy || {}
  if ([facial.right, facial.left].some((s) => s && s !== 'None')) add('red-flag', 'Facial nerve weakness recorded', 'Document the House-Brackmann grade and examine the ear and parotid.', 'house-brackmann-1985')
  const mass = sheet.noseMass || {}
  if ([mass.right, mass.left].filter((s) => s && s !== 'None').length === 1) add('red-flag', 'Unilateral nasal mass', 'Unilateral nasal masses need endoscopy and imaging before any treatment.')

  const hearingComplaint = /hearing|ear/.test(text)
  const recentAudiogram = database.one("SELECT id FROM audiograms WHERE patient_id = ? AND test_date >= date('now', '-1 year')", context.patient.id)
  if (hearingComplaint && !recentAudiogram) add('check', 'No audiogram in the last year', 'Order pure-tone audiometry and tympanometry?')

  // Working diagnoses to consider, from whatever has been recorded so far
  // (complaint, history, note, marked findings). Nothing has to be filled in first.
  const diagnoses = sheet.diagnosis || (current && current.diagnosis ? [current.diagnosis] : [])
  const considered = diagnoses.length ? [] : considerDiagnoses(text)
  for (const c of considered) {
    out.push({ kind: 'diagnosis', title: c.label, detail: `Consider: ${c.why}. Confirm clinically before accepting.`, source: 'Rule' })
  }
  const template = treatmentTemplates.templateFor(diagnoses.length ? diagnoses : considered.slice(0, 1).map((c) => c.label))
  if (template) {
    out.push({
      kind: 'treatment', title: `Treatment plan template: ${template.title}`, source: 'Rule',
      detail: JSON.stringify({ ref: template.ref, refLabel: refLabel(template.ref), lines: template.lines }),
    })
  }
  return out
}

const DIAGNOSIS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['candidates', 'nextSteps'],
  properties: {
    candidates: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['name', 'icd11', 'likelihood', 'rationale'],
        properties: { name: { type: 'string' }, icd11: { type: 'string' }, likelihood: { type: 'integer' }, rationale: { type: 'string' } },
      },
    },
    nextSteps: { type: 'array', items: { type: 'string' } },
  },
}

const AI_SYSTEM = `You support an ENT consultant. Suggest up to 4 differential diagnoses for the current visit, most likely first,
with its ICD-11 MMS code (WHO, 2025-01 release, e.g. AB31.2 for BPPV; never ICD-10), an estimated likelihood (0-100, they need not sum to 100) and a one-sentence rationale that cites the recorded findings.
Also list up to 3 next steps (investigations or checks). Only use the recorded facts.
Next steps must agree with current AAO-HNS / AAP clinical practice guidelines (for example, decongestants, antihistamines,
antibiotics and steroids are not recommended for otitis media with effusion). Never suggest a drug the patient is allergic to.
The doctor makes every decision.`

async function aiSuggestions(context) {
  const { data, model } = await ai.completeJson({ system: AI_SYSTEM, content: `<record>\n${context.text}\n</record>`, schema: DIAGNOSIS_SCHEMA, maxTokens: 3000 })
  const out = (data.candidates || []).slice(0, 4).map((c) => ({
    kind: 'diagnosis', title: `${c.name} (${c.icd11})`, detail: c.rationale, confidence: Math.max(0, Math.min(100, Number(c.likelihood) || 0)), source: 'AI',
  }))
  for (const step of (data.nextSteps || []).slice(0, 3)) out.push({ kind: 'check', title: step, detail: 'Suggested next step', source: 'AI' })
  return out
}

function toApi(row) {
  return {
    id: row.id, visitId: row.visit_id, kind: row.kind, title: row.title, detail: row.detail, confidence: row.confidence,
    source: row.source, status: row.status, decidedBy: row.decided_by, decidedAt: row.decided_at, createdAt: row.created_at,
  }
}

function list(visitId) {
  return database.all('SELECT * FROM ai_suggestions WHERE visit_id = ? ORDER BY created_at, id', visitId).map(toApi)
}

async function generate(req, visitId) {
  const visit = visitService.getById(visitId)
  const context = clinicalContext.build(visit.patientId, visitId)
  const suggestions = ruleSuggestions(context)
  let aiError = null
  // The AI part only runs after the doctor has agreed to it (consentService)
  const consentNeeded = ai.isEnabled() && !require('./consentService').hasConsent(req.user.id)
  if (ai.isEnabled() && !consentNeeded) {
    try {
      suggestions.push(...await aiSuggestions(context))
    } catch (error) {
      aiError = error.message
    }
  }
  database.transaction(() => {
    // New suggestions replace the old ones that were never decided
    database.run("DELETE FROM ai_suggestions WHERE visit_id = ? AND status = 'Pending'", visitId)
    for (const s of suggestions) {
      database.insert('ai_suggestions', { id: nextId('ai_suggestions'), visit_id: visitId, kind: s.kind, title: s.title.slice(0, 300), detail: s.detail, confidence: s.confidence ?? null, source: s.source, status: 'Pending', created_at: now() })
    }
  })
  audit.record(req, { action: 'AI_SUGGESTION_GENERATE', entityType: 'visit', entityId: visitId, metadata: { count: suggestions.length, aiUsed: ai.isEnabled() && !consentNeeded && !aiError, aiError, consentNeeded } })
  return { suggestions: list(visitId), ai: { ...ai.status(), error: aiError, consentNeeded } }
}

// Live decision support while the doctor types. Uses the unsaved draft
// (sheet, note, marked findings) together with the saved record, runs the
// rules only (fast, no AI) and saves nothing. Works with whatever is filled in.
function live(visitId, draft = {}) {
  const visit = visitService.getById(visitId)
  const context = clinicalContext.build(visit.patientId, visitId)
  const current = { ...context.current }
  if (draft.sheet && typeof draft.sheet === 'object') current.sheet = draft.sheet
  if (draft.note && typeof draft.note === 'object') current.note = draft.note
  if (Array.isArray(draft.examFindings)) current.examFindings = draft.examFindings
  if (Array.isArray(current.sheet.complaint) && current.sheet.complaint.length) current.complaint = current.sheet.complaint.join(', ')
  const suggestions = ruleSuggestions({ ...context, current })
  // Which parts of the record the suggestions are based on
  const used = []
  if (current.complaint || (current.sheet.complaint || []).length) used.push('complaint')
  if (current.sheet.hpi) used.push('history')
  if (Object.values(current.note || {}).some(Boolean)) used.push('note')
  if ((current.examFindings || []).length) used.push('examination')
  if (context.allergies.length) used.push('allergies')
  if ((current.sheet.diagnosis || []).length) used.push('diagnosis')
  return { suggestions, basedOn: used }
}

function decide(req, id, decision) {
  if (!['Accepted', 'Rejected'].includes(decision)) throw badRequest('decision must be Accepted or Rejected')
  const row = database.one('SELECT * FROM ai_suggestions WHERE id = ?', id)
  if (!row) throw notFound('Suggestion')
  database.update('ai_suggestions', id, { status: decision, decided_by: req.user.id, decided_at: now() })

  // Accepting a diagnosis adds it to the visit; accepting a template fills empty plan lines
  if (decision === 'Accepted' && row.kind === 'diagnosis') {
    const visit = visitService.getById(row.visit_id)
    const label = matchDiagnosisLabel(row.title)
    const current = visit.sheet.diagnosis || []
    if (!current.includes(label)) visitService.update(req, row.visit_id, { sheet: { ...visit.sheet, diagnosis: [...current, label] } })
  }
  if (decision === 'Accepted' && row.kind === 'treatment') {
    const template = JSON.parse(row.detail)
    const existing = visitService.listPlans(row.visit_id).filter((p) => p.plan)
    const lines = template.lines.slice(0, 1).map((l, i) => ({ line: i + 1, ...l, status: i === 0 ? 'Active' : 'Planned' })).filter((l) => !existing.some((e) => e.line === l.line))
    if (lines.length) visitService.savePlans(req, row.visit_id, { lines })
  }
  audit.record(req, { action: decision === 'Accepted' ? 'AI_SUGGESTION_ACCEPT' : 'AI_SUGGESTION_REJECT', entityType: 'suggestion', entityId: id, metadata: { visitId: row.visit_id, kind: row.kind, source: row.source } })
  return toApi(database.one('SELECT * FROM ai_suggestions WHERE id = ?', id))
}

// Uses the catalog label when the AI named a known diagnosis
function matchDiagnosisLabel(title) {
  const name = title.replace(/\s*\([^)]*\)\s*$/, '').toLowerCase()
  const known = DIAGNOSES.find((d) => d.name.toLowerCase() === name)
  return known ? known.label : title
}

module.exports = { live, generate, decide, list, ruleSuggestions }
