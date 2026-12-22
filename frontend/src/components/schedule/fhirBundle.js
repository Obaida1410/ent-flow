// =========================================================
// fhirBundle.js
// Builds a FHIR R4 "collection" Bundle for a referral from the patient
// record returned by GET /api/patients/:id/record, so another system
// can import the patient, the visit, diagnoses, allergies, medicines,
// the latest audiogram and the referral letter.
// Codes: diagnoses carry their ICD-11 MMS code when the text contains one,
// e.g. "Benign paroxysmal positional vertigo (AB31.2)". Older notes that
// still hold an ICD-10 code are exported with the ICD-10 system.
// =========================================================

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(16).slice(2) + Date.now().toString(16))

// Base64 of UTF-8 text (letters may contain Arabic)
function toBase64(text) {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  bytes.forEach((b) => { binary += String.fromCharCode(b) })
  return btoa(binary)
}

const ICD11 = /\(([0-9A-HJ-NP-Z][A-HJ-NP-Z][0-9][0-9A-HJ-NP-Z](?:\.[0-9A-HJ-NP-Z]{1,2})?)\)\s*$/
const ICD10 = /\(([A-Z]\d{2}(?:\.\d+)?)[^)]*\)\s*$/

function icdCoding(label) {
  const display = label.replace(/\s*\([^)]*\)\s*$/, '')
  const m11 = ICD11.exec(label)
  if (m11) return { coding: [{ system: 'http://id.who.int/icd/release/11/mms', version: '2025-01', code: m11[1], display }], text: display }
  const m10 = ICD10.exec(label)
  if (m10) return { coding: [{ system: 'http://hl7.org/fhir/sid/icd-10', code: m10[1], display }], text: display }
  return { text: label }
}

const FREQUENCIES = [250, 500, 1000, 2000, 4000, 8000]

export function buildReferralBundle({ record, referral, letter, full = false }) {
  const entries = []
  const add = (resource) => {
    const id = uuid()
    entries.push({ fullUrl: `urn:uuid:${id}`, resource: { id, ...resource } })
    return `urn:uuid:${id}`
  }
  const p = record.patient

  const patientRef = add({
    resourceType: 'Patient',
    identifier: [{ system: 'urn:ent-flow:patient-id', value: p.id }, { system: 'urn:ent-flow:file-no', value: p.fileNo }],
    name: [{ text: p.fullName }],
    gender: p.sex === 'Male' ? 'male' : p.sex === 'Female' ? 'female' : 'unknown',
    birthDate: p.dateOfBirth || undefined,
    telecom: p.phone ? [{ system: 'phone', value: p.phone }] : undefined,
    contact: p.isChild && p.guardianName ? [{ relationship: [{ text: p.guardianRelation || 'Guardian' }], name: { text: p.guardianName }, telecom: p.guardianPhone ? [{ system: 'phone', value: p.guardianPhone }] : undefined }] : undefined,
  })

  // v2.7: "full" sends every visit (not only the latest), lab results,
  // the patient history and the latest intake answers, so the receiving
  // clinic does not need to repeat the intake.
  const visitsOut = full ? (record.visits || []) : (record.visits || []).slice(0, 1)
  let encounterRef
  let firstEncounterRef
  for (const visit of visitsOut) {
    encounterRef = add({
      resourceType: 'Encounter',
      status: visit.status === 'Completed' ? 'finished' : 'in-progress',
      class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB', display: 'ambulatory' },
      subject: { reference: patientRef },
      period: { start: visit.visitDate, end: visit.completedAt || undefined },
      reasonCode: visit.complaint ? [{ text: visit.complaint }] : undefined,
    })
    const diagnoses = (visit.sheet && visit.sheet.diagnosis) || (visit.diagnosis ? visit.diagnosis.split('; ') : [])
    for (const d of diagnoses) {
      add({
        resourceType: 'Condition',
        clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
        verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status', code: 'provisional' }] },
        code: icdCoding(d),
        subject: { reference: patientRef },
        encounter: { reference: encounterRef },
        recordedDate: visit.visitDate || undefined,
      })
    }
    if (!firstEncounterRef) firstEncounterRef = encounterRef
  }
  encounterRef = firstEncounterRef

  for (const a of record.allergies || []) {
    add({
      resourceType: 'AllergyIntolerance',
      category: [a.type === 'Food' ? 'food' : a.type === 'Drug' ? 'medication' : 'environment'],
      code: { text: a.substance },
      patient: { reference: patientRef },
      reaction: a.reaction ? [{ manifestation: [{ text: a.reaction }], severity: /severe|life/i.test(a.severity || '') ? 'severe' : /moderate/i.test(a.severity || '') ? 'moderate' : 'mild' }] : undefined,
    })
  }

  for (const m of (record.medications || []).filter((x) => x.status === 'Continue')) {
    add({ resourceType: 'MedicationStatement', status: 'active', medicationCodeableConcept: { text: m.name }, subject: { reference: patientRef }, dosage: m.dose ? [{ text: m.dose }] : undefined })
  }

  const audiogram = (record.audiograms || [])[0]
  if (audiogram) {
    const component = []
    for (const [side, values] of [['Right', audiogram.right], ['Left', audiogram.left]]) {
      values.forEach((db, i) => component.push({ code: { text: `${side} ear threshold ${FREQUENCIES[i]} Hz` }, valueQuantity: { value: db, unit: 'dB HL' } }))
    }
    add({ resourceType: 'Observation', status: 'final', code: { text: 'Pure-tone audiogram' }, subject: { reference: patientRef }, effectiveDateTime: audiogram.testDate, component })
  }

  if (full) {
    // Lab results: value, the fixed unit and the date of the test
    for (const l of record.labs || []) {
      add({
        resourceType: 'Observation', status: 'final',
        category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory' }] }],
        code: { text: l.testName }, subject: { reference: patientRef }, effectiveDateTime: l.takenAt,
        ...(l.value !== null && l.value !== undefined ? { valueQuantity: { value: l.value, unit: l.unit } } : { valueString: l.valueText }),
        note: l.note ? [{ text: l.note }] : undefined,
      })
    }
    // Patient history and the latest intake answers, as readable text
    const summary = historyText(record)
    if (summary) {
      add({
        resourceType: 'DocumentReference', status: 'current', type: { text: 'Patient history and intake' },
        subject: { reference: patientRef }, date: new Date().toISOString(),
        content: [{ attachment: { contentType: 'text/plain; charset=utf-8', title: 'Patient history and intake', data: toBase64(summary) } }],
      })
    }
  }

  add({
    resourceType: 'DocumentReference',
    status: 'current',
    type: { text: 'Referral letter' },
    subject: { reference: patientRef },
    date: new Date().toISOString(),
    description: `Referral to ${referral.counterpart}${referral.reason ? `: ${referral.reason}` : ''}`,
    context: encounterRef ? { encounter: [{ reference: encounterRef }] } : undefined,
    content: [{ attachment: { contentType: 'text/plain; charset=utf-8', title: `Referral ${referral.id}`, data: toBase64(letter || '') } }],
  })

  return { resourceType: 'Bundle', type: 'collection', timestamp: new Date().toISOString(), entry: entries }
}

const show = (v) => (Array.isArray(v) ? v.join(', ') : typeof v === 'object' && v ? Object.entries(v).map(([k, x]) => `${k}: ${x}`).join('; ') : String(v))
const label = (k) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())

// Plain-text history (personal, past, family) + latest intake answers
export function historyText(record) {
  const lines = []
  const h = (record.history && record.history.data) || {}
  const hk = Object.keys(h).filter((k) => h[k] !== '' && h[k] !== null && !(Array.isArray(h[k]) && !h[k].length))
  if (hk.length) {
    lines.push('PATIENT HISTORY' + (record.history.updatedAt ? ` (updated ${record.history.updatedAt.slice(0, 10)})` : ''))
    for (const k of hk) lines.push(`- ${label(k)}: ${show(h[k])}`)
  }
  const a = record.intake && record.intake.answers
  if (a) {
    lines.push('', `LATEST INTAKE (${String(record.intake.createdAt || '').slice(0, 10)}, ${a.source || 'patient'})`)
    for (const k of Object.keys(a).filter((x) => !['consent', 'source'].includes(x))) {
      if (a[k] === '' || a[k] === null || (Array.isArray(a[k]) && !a[k].length)) continue
      lines.push(`- ${label(k)}: ${show(a[k])}`)
    }
  }
  return lines.join('\n').trim()
}

export function downloadJson(object, filename) {
  const blob = new Blob([JSON.stringify(object, null, 2)], { type: 'application/fhir+json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}
