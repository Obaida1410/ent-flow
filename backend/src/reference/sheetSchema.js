// =========================================================
// sheetSchema.js
// The clinic's paper ENT sheet ("SHEET-4", 2 pages) turned into
// structured fields, in the same order as the paper.
//
// part: 'patient'  -> stored once per patient (medical_history table):
//                    personal data, past history and family history.
// part: 'visit'    -> stored per visit (visits.sheet): complaint,
//                    examination, investigations, plan, operation, visits.
//
// Field kinds:
//   select    one value from the list (typed value allowed)
//   multi     several values from the list (typed values allowed)
//   text      short text with autocomplete from the list
//   long      long text with phrase suggestions and dictation
//   sides     the same field for Right and Left (stored as {right, left})
//   number    a number
//
// "options" is the key of a list in options.js. The frontend draws the
// form from this file, and the backend checks saved keys against it,
// so the paper, the screen and the database always match.
// =========================================================

const SHEET_SECTIONS = [
  {
    id: 'personal', title: 'Personal data', part: 'patient',
    fields: [
      { id: 'residence', label: 'Residence', kind: 'select', options: 'residence' },
      { id: 'maritalStatus', label: 'Marital status', kind: 'select', options: 'maritalStatus' },
      { id: 'work', label: 'Work', kind: 'select', options: 'occupation' },
      { id: 'habits', label: 'Habits', kind: 'multi', options: 'habits' },
      { id: 'cigarettesPerDay', label: 'Cigarettes per day', kind: 'number', min: 0, max: 200, showIf: { field: 'habits', includesAny: ['Cigarette smoker', 'Ex-smoker'] } },
      { id: 'smokingYears', label: 'Years of smoking', kind: 'number', min: 0, max: 90, showIf: { field: 'habits', includesAny: ['Cigarette smoker', 'Ex-smoker'] } },
      { id: 'smokingIndex', label: 'Smoking index (cigarettes/day × years)', kind: 'computed', formula: 'smokingIndex', showIf: { field: 'habits', includesAny: ['Cigarette smoker', 'Ex-smoker'] } },
      { id: 'tele', label: 'Tele (phone)', kind: 'text', options: null },
    ],
  },
  {
    id: 'pastHistory', title: 'Past history', part: 'patient',
    fields: [
      { id: 'medicalProblems', label: 'Medical problems', kind: 'multi', options: 'medicalProblems' },
      { id: 'drugs', label: 'Drugs', kind: 'multi', options: 'drugs' },
      { id: 'operationsNotRelated', label: 'Previous operations (not related)', kind: 'multi', options: 'previousOperationsUnrelated' },
      { id: 'operationsRelated', label: 'Previous operations (related, ENT)', kind: 'multi', options: 'previousOperationsRelated' },
    ],
  },
  {
    id: 'familyHistory', title: 'Family history', part: 'patient',
    fields: [
      { id: 'familyHistory', label: 'Family history', kind: 'multi', options: 'familyHistory' },
      { id: 'familyHistoryDetail', label: 'Details', kind: 'long', options: 'familyHistory' },
    ],
  },
  {
    id: 'complaint', title: 'Complaint & history', part: 'visit',
    fields: [
      { id: 'complaint', label: 'Complaint', kind: 'multi', options: 'complaint' },
      { id: 'complaintDuration', label: 'Duration', kind: 'select', options: 'complaintDuration' },
      { id: 'hpi', label: 'History of present illness', kind: 'long', options: 'hpiPhrases' },
    ],
  },
  {
    // Doctor's request: the diagnosis sits with the complaint and history, before the examination and treatment
    id: 'diagnosis', title: 'Diagnosis', part: 'visit',
    fields: [
      { id: 'diagnosis', label: 'Diagnosis', kind: 'multi', hint: 'ICD-11 coded', options: 'diagnosis' },
    ],
  },
  {
    id: 'ear', title: 'Ear', group: 'Examination', part: 'visit', figure: 'ear',
    fields: [
      { id: 'earSwelling', label: 'Swelling', kind: 'sides', options: 'earSwelling' },
      { id: 'earTenderness', label: 'Tenderness', kind: 'sides', options: 'earTenderness' },
      { id: 'earDischarge', label: 'Discharge', kind: 'sides', options: 'earDischarge' },
      { id: 'rinne', label: 'Rinné', kind: 'sides', options: 'rinne' },
      { id: 'weber', label: 'Weber', kind: 'select', options: 'weber' },
      { id: 'fistula', label: 'Fistula test', kind: 'sides', options: 'fistula' },
      { id: 'earDeformity', label: 'Deformity', kind: 'sides', options: 'earDeformity' },
      { id: 'battleSign', label: 'Battle sign', kind: 'sides', options: 'battleSign' },
      { id: 'facialPalsy', label: 'Facial palsy', kind: 'sides', options: 'facialPalsy' },
      { id: 'earOthers', label: 'Others', kind: 'sides', options: 'earOthers' },
    ],
  },
  {
    id: 'vestibular', title: 'Vestibular (balance)', group: 'Examination', part: 'visit',
    fields: [
      { id: 'romberg', label: 'Romberg test', kind: 'select', options: 'romberg' },
      { id: 'dixHallpike', label: 'Dix-Hallpike', kind: 'select', options: 'dixHallpike' },
      { id: 'highSteppage', label: 'High steppage gait', kind: 'select', options: 'highSteppage' },
      { id: 'headShaking', label: 'Head shaking', kind: 'select', options: 'headShaking' },
      { id: 'headThrust', label: 'Head thrust (impulse)', kind: 'select', options: 'headThrust' },
      { id: 'caloric', label: 'Caloric test', kind: 'select', options: 'caloric' },
      { id: 'vestibularOthers', label: 'Others', kind: 'multi', options: 'vestibularOthers' },
    ],
  },
  {
    id: 'nose', title: 'Nose', group: 'Examination', part: 'visit', figure: 'nose',
    fields: [
      { id: 'septum', label: 'Septum', kind: 'sides', options: 'septum' },
      { id: 'inferiorTurbinate', label: 'Inferior turbinate', kind: 'sides', options: 'inferiorTurbinate' },
      { id: 'bleeders', label: 'Bleeders', kind: 'sides', options: 'bleeders' },
      { id: 'noseDischarge', label: 'Discharge', kind: 'sides', options: 'noseDischarge' },
      { id: 'polypGrade', label: 'Polyps: grade', kind: 'sides', options: 'polypGrade' },
      { id: 'noseMass', label: 'Mass', kind: 'sides', options: 'noseMass' },
      { id: 'eye', label: 'Eye', kind: 'sides', options: 'eye' },
      { id: 'nasopharynx', label: 'Nasopharynx', kind: 'select', options: 'nasopharynx' },
      { id: 'externalDeformity', label: 'Deformity', kind: 'select', options: 'externalNoseDeformity' },
      { id: 'noseEdema', label: 'Oedema', kind: 'select', options: 'noseEdema' },
    ],
  },
  {
    id: 'oropharynx', title: 'Oropharynx', group: 'Examination', part: 'visit', figure: 'mallampati',
    fields: [
      { id: 'tonsils', label: 'Tonsils', kind: 'select', options: 'tonsils' },
      { id: 'adenoid', label: 'Adenoid', kind: 'select', options: 'adenoid' },
      { id: 'softPalate', label: 'Soft palate', kind: 'select', options: 'softPalate' },
      { id: 'uvula', label: 'Uvula', kind: 'select', options: 'uvula' },
      { id: 'tongue', label: 'Tongue', kind: 'select', options: 'tongue' },
      { id: 'sublingual', label: 'Sublingual area', kind: 'select', options: 'sublingual' },
      { id: 'buccalMucosa', label: 'Buccal mucosa', kind: 'select', options: 'buccalMucosa' },
      { id: 'refluxSigns', label: 'Signs of reflux', kind: 'multi', options: 'refluxSigns' },
      { id: 'mallampati', label: 'Mallampati classification', kind: 'select', options: 'mallampati' },
    ],
  },
  {
    id: 'larynx', title: 'Larynx, head & neck', group: 'Examination', part: 'visit', figure: 'larynx',
    fields: [
      { id: 'lymphNode', label: 'Lymph node', kind: 'multi', options: 'lymphNode' },
      { id: 'neckSwelling', label: 'Swelling', kind: 'multi', options: 'neckSwelling' },
      { id: 'mouresSign', label: "Moure's sign", kind: 'select', options: 'mouresSign' },
      { id: 'thyroid', label: 'Thyroid', kind: 'select', options: 'thyroid' },
      { id: 'parotid', label: 'Parotid', kind: 'select', options: 'parotid' },
      { id: 'submandibular', label: 'Submandibular', kind: 'select', options: 'submandibular' },
      { id: 'indirectLaryngoscopy', label: 'Indirect laryngoscope', kind: 'multi', options: 'indirectLaryngoscopy' },
      { id: 'larynxOthers', label: 'Others', kind: 'multi', options: 'laryngealOthers' },
    ],
  },
  {
    id: 'investigations', title: 'Investigations', part: 'visit',
    fields: [
      { id: 'investigationsPresent', label: 'Present', kind: 'multi', options: 'investigations' },
      { id: 'investigationsPresentRevealed', label: 'Revealed', kind: 'multi', options: 'investigationResults' },
      { id: 'investigationsNeed', label: 'Need', kind: 'multi', options: 'investigations' },
      { id: 'investigationsNeedRevealed', label: 'Revealed', kind: 'multi', options: 'investigationResults' },
    ],
  },
  {
    id: 'plan', title: 'Treatment & follow-up', part: 'visit',
    fields: [
      { id: 'treatment', label: 'Treatment', kind: 'multi', options: 'treatment' },
      { id: 'followUp', label: 'Follow up', kind: 'select', options: 'followUp' },
      { id: 'operationNeeded', label: 'Operation needed', kind: 'multi', options: 'operationNeeded' },
      { id: 'operativeData', label: 'Operative data', kind: 'long', options: 'operativeData' },
    ],
  },
]

const FIELD_INDEX = {}
for (const section of SHEET_SECTIONS) for (const field of section.fields) FIELD_INDEX[field.id] = { ...field, part: section.part, section: section.id }

// Keeps only known fields of the given part and checks their shape.
// Returns a clean object; throws a message string on bad input.
function cleanSheet(data, part) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Sheet must be an object')
  const out = {}
  for (const [key, value] of Object.entries(data)) {
    const field = FIELD_INDEX[key]
    if (!field || field.part !== part || field.kind === 'computed') continue
    if (value === null || value === undefined || value === '') continue
    out[key] = cleanValue(field, value)
  }
  // The smoking index is always computed on the server
  if (part === 'patient' && out.cigarettesPerDay !== undefined && out.smokingYears !== undefined) {
    out.smokingIndex = out.cigarettesPerDay * out.smokingYears
  }
  return out
}

function cleanValue(field, value) {
  const clip = (s) => String(s).trim().slice(0, field.kind === 'long' ? 5000 : 300)
  switch (field.kind) {
    case 'number': {
      const n = Number(value)
      if (!Number.isFinite(n) || n < (field.min ?? -Infinity) || n > (field.max ?? Infinity)) throw new Error(`${field.label} must be a number`)
      return n
    }
    case 'multi':
      if (!Array.isArray(value)) throw new Error(`${field.label} must be a list`)
      return [...new Set(value.map(clip).filter(Boolean))].slice(0, 30)
    case 'sides': {
      if (typeof value !== 'object' || Array.isArray(value)) throw new Error(`${field.label} must have right and left values`)
      const side = (v) => (Array.isArray(v) ? v.map(clip).filter(Boolean) : v ? clip(v) : null)
      return { right: side(value.right), left: side(value.left) }
    }
    default:
      if (typeof value !== 'string') throw new Error(`${field.label} must be text`)
      return clip(value)
  }
}

module.exports = { SHEET_SECTIONS, FIELD_INDEX, cleanSheet }
