// =========================================================
// fhirBundle.js
// Builds a FHIR R4 "collection" Bundle for a referral from the patient
// record returned by GET /api/patients/:id/record, so another system
// can import the patient, the visit, diagnoses, allergies, medicines,
// the latest audiogram and the referral letter.
// Codes: diagnoses carry their ICD-10 code when the text contains one,
// e.g. "Acute otitis externa (H60.5)".
// =========================================================

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(16).slice(2) + Date.now().toString(16))

// Base64 of UTF-8 text (letters may contain Arabic)
function toBase64(text) {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  bytes.forEach((b) => { binary += String.fromCharCode(b) })
  return btoa(binary)
}

function icdCoding(label) {
  const match = /\(([A-Z]\d{2}(?:\.\d+)?)[^)]*\)\s*$/.exec(label)
  const display = label.replace(/\s*\([^)]*\)\s*$/, '')
  return match
    ? { coding: [{ system: 'http://hl7.org/fhir/sid/icd-10', code: match[1], display }], text: display }
    : { text: label }
}

const FREQUENCIES = [250, 500, 1000, 2000, 4000, 8000]

export function buildReferralBundle({ record, referral, letter }) {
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

  const visit = (record.visits || [])[0]
  let encounterRef
  if (visit) {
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
      })
    }
  }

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

export function downloadJson(object, filename) {
  const blob = new Blob([JSON.stringify(object, null, 2)], { type: 'application/fhir+json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}
