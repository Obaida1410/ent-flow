// =========================================================
// sources.js  (v2.7, doctor's request: "databases version check")
// The version / date of every reference source the app uses, shown on
// the "Sources & versions" card so the doctor can see how current each is.
// Update `checked` whenever a source is reviewed.
// =========================================================
const { REFERENCES } = require('./clinicalReferences')
const { LAB_TESTS } = require('./labTests')
const { DIAGNOSES, DRUGS } = require('./catalog')

function list({ ai, consentVersion }) {
  const guidelines = Object.values(REFERENCES)
  const newest = Math.max(...guidelines.map((g) => g.year))
  return [
    { id: 'icd', name: 'Diagnosis codes', source: 'WHO ICD-11 for Mortality and Morbidity Statistics', version: '2025-01 release', checked: '2026-12-08', kind: 'Local list', detail: `${DIAGNOSES.length} common ENT diagnoses, codes checked on icd.who.int`, url: 'https://icd.who.int/browse/2025-01/mms/en' },
    { id: 'drugs', name: 'Drug catalog', source: 'Clinic catalog (ENT formulary + Egyptian brands)', version: 'v2.6', checked: '2026-11-24', kind: 'Local list', detail: `${DRUGS.length} medicines with doses, class and allergy checks` },
    { id: 'openfda', name: 'Drug search (outside the catalog)', source: 'openFDA drug label API (U.S. FDA)', version: 'Live', checked: 'Each search', kind: 'Live API', url: 'https://open.fda.gov/apis/drug/' },
    { id: 'guidelines', name: 'Clinical guidelines', source: 'AAO-HNS / AAP / WHO and others', version: `${guidelines.length} guidelines, newest ${newest}`, checked: '2026-11-24', kind: 'Local list', detail: 'Each guideline shows its own year in the decision support references' },
    { id: 'labs', name: 'Lab tests and units', source: 'Clinic lab catalog', version: '2026-12', checked: '2026-12-08', kind: 'Local list', detail: `${LAB_TESTS.length} tests, one fixed unit each` },
    { id: 'ai', name: 'AI decision support', source: ai.enabled ? `Google Gemini API: ${ai.model}${ai.fallbackModel ? ` (backup ${ai.fallbackModel})` : ''}` : 'Off (rules only)', version: ai.enabled ? ai.model : '—', checked: 'Each request', kind: 'Live API', detail: `Doctor consent text version ${consentVersion}` },
    { id: 'news', name: 'ENT news', source: 'PubMed (NCBI E-utilities)', version: 'Live, last 60 days', checked: 'Hourly cache', kind: 'Live API', url: 'https://www.ncbi.nlm.nih.gov/books/NBK25501/' },
  ]
}

module.exports = { list }
