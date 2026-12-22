// =========================================================
// labTests.js  (v2.7, doctor's request)
// Lab tests the ENT clinic records. Each test has ONE fixed unit, so every
// result in the database uses the same unit and results can be compared
// over time. Units follow common Egyptian lab reports (conventional units).
// kind: 'number' (value + unit) or 'text' (e.g. a culture result).
// =========================================================
const LAB_TESTS = [
  { code: 'HB', name: 'Haemoglobin', unit: 'g/dL', group: 'Blood count', kind: 'number', max: 30 },
  { code: 'WBC', name: 'White blood cells', unit: '×10³/µL', group: 'Blood count', kind: 'number', max: 500 },
  { code: 'PLT', name: 'Platelets', unit: '×10³/µL', group: 'Blood count', kind: 'number', max: 3000 },
  { code: 'NEUT', name: 'Neutrophils', unit: '%', group: 'Blood count', kind: 'number', max: 100 },
  { code: 'EOS', name: 'Eosinophils', unit: '%', group: 'Blood count', kind: 'number', max: 100 },
  { code: 'ESR', name: 'ESR (1st hour)', unit: 'mm/h', group: 'Inflammation', kind: 'number', max: 200 },
  { code: 'CRP', name: 'C-reactive protein', unit: 'mg/L', group: 'Inflammation', kind: 'number', max: 1000 },
  { code: 'ASO', name: 'ASO titre', unit: 'IU/mL', group: 'Inflammation', kind: 'number', max: 10000 },
  { code: 'IGE', name: 'Total IgE', unit: 'IU/mL', group: 'Allergy', kind: 'number', max: 100000 },
  { code: 'FBG', name: 'Fasting blood glucose', unit: 'mg/dL', group: 'Metabolic', kind: 'number', max: 2000 },
  { code: 'RBG', name: 'Random blood glucose', unit: 'mg/dL', group: 'Metabolic', kind: 'number', max: 2000 },
  { code: 'HBA1C', name: 'HbA1c', unit: '%', group: 'Metabolic', kind: 'number', max: 25 },
  { code: 'CREAT', name: 'Serum creatinine', unit: 'mg/dL', group: 'Kidney & liver', kind: 'number', max: 50 },
  { code: 'ALT', name: 'ALT', unit: 'U/L', group: 'Kidney & liver', kind: 'number', max: 20000 },
  { code: 'AST', name: 'AST', unit: 'U/L', group: 'Kidney & liver', kind: 'number', max: 20000 },
  { code: 'TSH', name: 'TSH', unit: 'mIU/L', group: 'Thyroid', kind: 'number', max: 500 },
  { code: 'FT4', name: 'Free T4', unit: 'ng/dL', group: 'Thyroid', kind: 'number', max: 20 },
  { code: 'CA', name: 'Serum calcium', unit: 'mg/dL', group: 'Thyroid', kind: 'number', max: 30 },
  { code: 'PT', name: 'Prothrombin time', unit: 'seconds', group: 'Before surgery', kind: 'number', max: 200 },
  { code: 'INR', name: 'INR', unit: 'ratio', group: 'Before surgery', kind: 'number', max: 20 },
  { code: 'APTT', name: 'aPTT', unit: 'seconds', group: 'Before surgery', kind: 'number', max: 300 },
  { code: 'VITD', name: 'Vitamin D (25-OH)', unit: 'ng/mL', group: 'Other', kind: 'number', max: 500 },
  { code: 'FERR', name: 'Ferritin', unit: 'ng/mL', group: 'Other', kind: 'number', max: 100000 },
  { code: 'SWAB', name: 'Throat / ear swab culture', unit: 'result', group: 'Microbiology', kind: 'text' },
  { code: 'OTHER', name: 'Other test (write the name in the note)', unit: 'result', group: 'Other', kind: 'text' },
]
const LAB_BY_CODE = Object.fromEntries(LAB_TESTS.map((t) => [t.code, t]))

module.exports = { LAB_TESTS, LAB_BY_CODE }
