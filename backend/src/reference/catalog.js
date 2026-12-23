// =========================================================
// catalog.js
// Local drug and diagnosis lists used for autocomplete and the
// prescription safety checks. They are suggestions only: the doctor can
// prescribe anything, and openFDA results are added when searching.
//
// "class" groups drugs for allergy cross-checks and duplicate checks.
// "doses" fill the dose dropdown. Doses are common adult/paediatric
// presentations, NOT dosing advice; the doctor confirms every line.
// =========================================================

const DRUGS = [
  { name: 'Amoxicillin 500 mg capsules', generic: 'amoxicillin', class: 'penicillin', route: 'Oral', doses: ['1 capsule'] },
  { name: 'Amoxicillin suspension 250 mg / 5 ml', generic: 'amoxicillin', class: 'penicillin', route: 'Oral', doses: ['5 ml', '7.5 ml', '10 ml'], paediatric: true },
  { name: 'Amoxicillin / clavulanate 1 g tablets', generic: 'amoxicillin and clavulanate', class: 'penicillin', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Amoxicillin / clavulanate suspension 457 mg / 5 ml', generic: 'amoxicillin and clavulanate', class: 'penicillin', route: 'Oral', doses: ['2.5 ml', '5 ml', '7.5 ml'], paediatric: true },
  { name: 'Cefuroxime 500 mg tablets', generic: 'cefuroxime', class: 'cephalosporin', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Cefixime 400 mg capsules', generic: 'cefixime', class: 'cephalosporin', route: 'Oral', doses: ['1 capsule'] },
  { name: 'Azithromycin 500 mg tablets', generic: 'azithromycin', class: 'macrolide', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Azithromycin suspension 200 mg / 5 ml', generic: 'azithromycin', class: 'macrolide', route: 'Oral', doses: ['2.5 ml', '5 ml', '7.5 ml'], paediatric: true },
  { name: 'Clarithromycin 500 mg tablets', generic: 'clarithromycin', class: 'macrolide', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Clindamycin 300 mg capsules', generic: 'clindamycin', class: 'lincosamide', route: 'Oral', doses: ['1 capsule'] },
  { name: 'Levofloxacin 500 mg tablets', generic: 'levofloxacin', class: 'fluoroquinolone', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Ibuprofen 400 mg tablets', generic: 'ibuprofen', class: 'nsaid', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Ibuprofen suspension 100 mg / 5 ml', generic: 'ibuprofen', class: 'nsaid', route: 'Oral', doses: ['5 ml', '7.5 ml', '10 ml'], paediatric: true },
  { name: 'Diclofenac potassium 50 mg tablets', generic: 'diclofenac', class: 'nsaid', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Paracetamol 500 mg tablets', generic: 'acetaminophen', class: 'analgesic', route: 'Oral', doses: ['1 tablet', '2 tablets'] },
  { name: 'Paracetamol suspension 120 mg / 5 ml', generic: 'acetaminophen', class: 'analgesic', route: 'Oral', doses: ['5 ml', '7 ml', '9 ml', '11 ml'], paediatric: true },
  { name: 'Codeine / paracetamol tablets', generic: 'codeine', class: 'opioid', route: 'Oral', doses: ['1 tablet'], restriction: 'codeine-under-12' },
  { name: 'Cetirizine 10 mg tablets', generic: 'cetirizine', class: 'antihistamine', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Cetirizine syrup 5 mg / 5 ml', generic: 'cetirizine', class: 'antihistamine', route: 'Oral', doses: ['2.5 ml', '5 ml'], paediatric: true },
  { name: 'Loratadine 10 mg tablets', generic: 'loratadine', class: 'antihistamine', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Desloratadine 5 mg tablets', generic: 'desloratadine', class: 'antihistamine', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Montelukast 10 mg tablets', generic: 'montelukast', class: 'leukotriene antagonist', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Montelukast 5 mg chewable tablets', generic: 'montelukast', class: 'leukotriene antagonist', route: 'Oral', doses: ['1 tablet'], paediatric: true },
  { name: 'Prednisolone 5 mg tablets', generic: 'prednisolone', class: 'systemic steroid', route: 'Oral', doses: ['1 tablet', '2 tablets', '4 tablets', '6 tablets', '8 tablets'] },
  { name: 'Betahistine 16 mg tablets', generic: 'betahistine', class: 'vestibular', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Mometasone nasal spray 50 mcg', generic: 'mometasone', class: 'nasal steroid', route: 'Nasal', doses: ['1 spray', '2 sprays'] },
  { name: 'Fluticasone propionate nasal spray 50 mcg', generic: 'fluticasone', class: 'nasal steroid', route: 'Nasal', doses: ['1 spray', '2 sprays'] },
  { name: 'Budesonide nasal spray 64 mcg', generic: 'budesonide', class: 'nasal steroid', route: 'Nasal', doses: ['1 spray', '2 sprays'] },
  { name: 'Azelastine nasal spray 0.1%', generic: 'azelastine', class: 'antihistamine', route: 'Nasal', doses: ['1 spray'] },
  { name: 'Xylometazoline 0.1% nasal spray', generic: 'xylometazoline', class: 'decongestant', route: 'Nasal', doses: ['1 spray'], maxDays: 5 },
  { name: 'Oxymetazoline 0.025% paediatric nasal drops', generic: 'oxymetazoline', class: 'decongestant', route: 'Nasal', doses: ['1 drop', '2 drops'], paediatric: true, maxDays: 5 },
  { name: 'Saline nasal spray 0.9%', generic: 'sodium chloride', class: 'saline', route: 'Nasal', doses: ['2 sprays'] },
  { name: 'Ciprofloxacin 0.3% ear drops', generic: 'ciprofloxacin', class: 'fluoroquinolone (topical)', route: 'Otic (ear)', doses: ['3 drops', '4 drops'] },
  { name: 'Ofloxacin 0.3% ear drops', generic: 'ofloxacin', class: 'fluoroquinolone (topical)', route: 'Otic (ear)', doses: ['5 drops', '10 drops'] },
  { name: 'Ciprofloxacin / dexamethasone ear drops', generic: 'ciprofloxacin and dexamethasone', class: 'fluoroquinolone (topical)', route: 'Otic (ear)', doses: ['4 drops'] },
  { name: 'Clotrimazole 1% ear drops', generic: 'clotrimazole', class: 'antifungal (topical)', route: 'Otic (ear)', doses: ['3 drops', '4 drops'] },
  { name: 'Sodium bicarbonate ear drops (wax softener)', generic: 'sodium bicarbonate', class: 'cerumenolytic', route: 'Otic (ear)', doses: ['3 drops', '5 drops'] },
  { name: 'Benzydamine 0.15% throat spray', generic: 'benzydamine', class: 'topical anti-inflammatory', route: 'Gargle / mouthwash', doses: ['2 sprays', '4 sprays'] },
  { name: 'Chlorhexidine 0.12% mouthwash', generic: 'chlorhexidine', class: 'antiseptic', route: 'Gargle / mouthwash', doses: ['15 ml'] },
  { name: 'Omeprazole 20 mg capsules', generic: 'omeprazole', class: 'proton pump inhibitor', route: 'Oral', doses: ['1 capsule'] },
  { name: 'Esomeprazole 40 mg tablets', generic: 'esomeprazole', class: 'proton pump inhibitor', route: 'Oral', doses: ['1 tablet'] },
  { name: 'Sodium alginate oral suspension', generic: 'sodium alginate', class: 'alginate', route: 'Oral', doses: ['10 ml'] },
  { name: 'Tranexamic acid 500 mg tablets', generic: 'tranexamic acid', class: 'antifibrinolytic', route: 'Oral', doses: ['1 tablet', '2 tablets'] },
]

// Common ENT diagnoses with ICD-11 codes, shown as "Name (code)".
// v2.7: moved from ICD-10 to ICD-11 (WHO ICD-11 for Mortality and
// Morbidity Statistics, 2025-01 release). Every code was checked on
// icd.who.int/browse/2025-01/mms on 2026-12-08. Side (left/right/both)
// is written in the note; ICD-11 adds it with an extension code.
const ICD_RELEASE = { system: 'ICD-11 MMS', release: '2025-01', checked: '2026-12-08' }
const DIAGNOSES = [
  ['Impacted cerumen', 'AA42'], ['Acute otitis externa', 'AA3Z'], ['Otomycosis', 'AA03'], ['Acute suppurative otitis media', 'AA90'],
  ['Otitis media with effusion (nonsuppurative otitis media)', 'AA8Z'], ['Chronic mucoid otitis media', 'AA82'],
  ['Chronic tubotympanic suppurative otitis media', 'AA91.0'], ['Chronic atticoantral suppurative otitis media', 'AA91.1'],
  ['Cholesteatoma of middle ear', 'AB12'],
  ['Perforation of tympanic membrane', 'AB13'], ['Eustachian tube dysfunction', 'AB10'], ['Otosclerosis', 'AB33'],
  ['Sudden idiopathic hearing loss', 'AB55'], ['Acquired sensorineural hearing loss', 'AB51.1'], ['Acquired conductive hearing loss', 'AB51.0'],
  ['Presbycusis', 'AB54'], ['Noise-induced hearing loss', 'AB37'], ['Tinnitus', 'MC41'],
  ['Benign paroxysmal positional vertigo', 'AB31.2'], ["Ménière's disease", 'AB31.0'], ['Vestibular neuronitis', 'AB30.0'],
  ['Allergic rhinitis', 'CA08.0'], ['Chronic rhinitis', 'CA09.0'], ['Acute sinusitis', 'CA01'], ['Chronic rhinosinusitis', 'CA0A'],
  ['Nasal polyp', 'CA0J'], ['Deviated nasal septum', 'CA0D'], ['Hypertrophy of nasal turbinates', 'CA0E'], ['Epistaxis', 'MD20'],
  ['Acute nasopharyngitis (common cold)', 'CA00'], ['Hypertrophy of adenoids', 'CA0F.1'], ['Hypertrophy of tonsils with adenoids', 'CA0F.3'],
  ['Acute tonsillitis', 'CA03'], ['Chronic tonsillitis', 'CA0F.Y'], ['Hypertrophy of tonsils', 'CA0F.0'], ['Peritonsillar abscess', 'CA0K.1'],
  ['Acute pharyngitis', 'CA02'], ['Chronic pharyngitis', 'CA09.2'], ['Acute laryngitis', 'CA05.0'], ['Chronic laryngitis', 'CA0G'],
  ['Nodules of vocal cords', 'CA0H.2'], ['Polyp of vocal cord', 'CA0H.1'], ['Paralysis of vocal cords', 'CA0H.0'], ['Dysphonia', 'MA82.1'],
  ['Gastro-oesophageal reflux disease', 'DA22'], ['Obstructive sleep apnoea', '7A41'], ['Nontoxic single thyroid nodule', '5A01.1'],
  ['Sialoadenitis', 'DA04.2'], ['Foreign body in ear', 'ND71'], ['Foreign body in nostril', 'ND72.1'], ['Bell palsy', '8B88.0'],
].map(([name, code]) => ({ name, code, label: `${name} (${code})` }))

// Penicillin allergy: other penicillins are contraindicated, cephalosporins need caution.
const ALLERGY_CLASS_RULES = [
  { allergen: /penicillin|amoxicillin|ampicillin/i, blocks: ['penicillin'], cautions: ['cephalosporin'] },
  { allergen: /cephalosporin|cef/i, blocks: ['cephalosporin'], cautions: ['penicillin'] },
  { allergen: /sulfa|sulphonamide|sulfonamide/i, blocks: ['sulfonamide'], cautions: [] },
  { allergen: /aspirin|nsaid|ibuprofen|diclofenac/i, blocks: ['nsaid'], cautions: [] },
  { allergen: /macrolide|azithro|clarithro|erythro/i, blocks: ['macrolide'], cautions: [] },
  { allergen: /codeine|opioid|morphine/i, blocks: ['opioid'], cautions: [] },
  { allergen: /quinolone|cipro|levoflox|oflox/i, blocks: ['fluoroquinolone', 'fluoroquinolone (topical)'], cautions: [] },
]

function findDrug(name) {
  if (!name) return null
  const lower = name.toLowerCase()
  return DRUGS.find((d) => d.name.toLowerCase() === lower) || DRUGS.find((d) => lower.includes(d.generic.split(' ')[0]))
}

// v2.6: brand names common in Egyptian pharmacies, mapped to the generic
// catalog entry (doses, class and allergy checks come from that entry).
// [brand, catalog name]
const EGYPT_BRANDS = [
  ['Hibiotic 1 g', 'Amoxicillin / clavulanate 1 g tablets'],
  ['Augmentin 1 g', 'Amoxicillin / clavulanate 1 g tablets'],
  ['Megamox 1 g', 'Amoxicillin / clavulanate 1 g tablets'],
  ['Curam 1 g', 'Amoxicillin / clavulanate 1 g tablets'],
  ['Augmentin 457 suspension', 'Amoxicillin / clavulanate suspension 457 mg / 5 ml'],
  ['E-Mox 500', 'Amoxicillin 500 mg capsules'],
  ['Zinnat 500', 'Cefuroxime 500 mg tablets'],
  ['Xithrone 500', 'Azithromycin 500 mg tablets'],
  ['Zithromax 500', 'Azithromycin 500 mg tablets'],
  ['Xithrone suspension', 'Azithromycin suspension 200 mg / 5 ml'],
  ['Klacid 500', 'Clarithromycin 500 mg tablets'],
  ['Dalacin C 300', 'Clindamycin 300 mg capsules'],
  ['Tavanic 500', 'Levofloxacin 500 mg tablets'],
  ['Brufen 400', 'Ibuprofen 400 mg tablets'],
  ['Cataflam 50', 'Diclofenac potassium 50 mg tablets'],
  ['Panadol 500', 'Paracetamol 500 mg tablets'],
  ['Cetal 500', 'Paracetamol 500 mg tablets'],
  ['Cetal suspension', 'Paracetamol suspension 120 mg / 5 ml'],
  ['Zyrtec 10', 'Cetirizine 10 mg tablets'],
  ['Claritine 10', 'Loratadine 10 mg tablets'],
  ['Aerius 5', 'Desloratadine 5 mg tablets'],
  ['Singulair 10', 'Montelukast 10 mg tablets'],
  ['Solupred 5', 'Prednisolone 5 mg tablets'],
  ['Betaserc 16', 'Betahistine 16 mg tablets'],
  ['Nasonex', 'Mometasone nasal spray 50 mcg'],
  ['Flixonase', 'Fluticasone propionate nasal spray 50 mcg'],
  ['Rhinocort', 'Budesonide nasal spray 64 mcg'],
  ['Otrivin', 'Xylometazoline 0.1% nasal spray'],
  ['Tantum Verde spray', 'Benzydamine 0.15% throat spray'],
  ['Kapron 500', 'Tranexamic acid 500 mg tablets'],
  ['Nexium 40', 'Esomeprazole 40 mg tablets'],
  ['Gaviscon', 'Sodium alginate oral suspension'],
].map(([brand, catalog]) => ({ brand, catalog }))

module.exports = { DRUGS, DIAGNOSES, ICD_RELEASE, ALLERGY_CLASS_RULES, findDrug, EGYPT_BRANDS }
