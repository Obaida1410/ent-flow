// =========================================================
// treatmentTemplates.js
// Starting points for the three-line treatment plan (first line,
// second line if the first fails, third line). The doctor picks a
// template, then edits every line; nothing is applied automatically.
// Each template names the guideline it summarises.
// =========================================================

const TEMPLATES = [
  {
    match: /effusion|nonsuppurative|mucoid/i, title: 'Otitis media with effusion', ref: 'aao-ome-2016',
    lines: [
      { approach: 'Watchful waiting', plan: 'Watchful waiting for 3 months from onset or diagnosis; audiometry; educate the family. Steroids, antibiotics, antihistamines and decongestants are not recommended for OME.', reviewIn: 'After 3 months' },
      { approach: 'Surgical', plan: 'Tympanostomy (ventilation) tubes if bilateral OME persists 3 months or more with documented hearing difficulty.', switchIf: 'Persistent effusion after 3 months', reviewIn: 'After 1 month' },
      { approach: 'Surgical', plan: 'Adenoidectomy (with myringotomy, with or without tubes) for children aged 4 years or older needing repeat surgery.', switchIf: 'Recurrence' },
    ],
  },
  {
    match: /acute (suppurative )?otitis media/i, title: 'Acute otitis media', ref: 'aap-aom-2013',
    lines: [
      { approach: 'Medical', plan: 'Analgesia (ibuprofen or paracetamol). High-dose amoxicillin, or observation with close follow-up in eligible non-severe cases.', medications: 'Amoxicillin; ibuprofen / paracetamol', reviewIn: 'After 3 days' },
      { approach: 'Medical', plan: 'Amoxicillin-clavulanate if no improvement in 48-72 hours (or a non-penicillin option if allergic).', switchIf: 'No improvement after 48 - 72 hours' },
      { approach: 'Medical', plan: 'Intramuscular ceftriaxone; consider tympanocentesis and culture for repeated failure.', switchIf: 'No improvement after 48 - 72 hours' },
    ],
  },
  {
    match: /otitis externa/i, title: 'Acute otitis externa', ref: 'aao-aoe-2014',
    lines: [
      { approach: 'Medical', plan: 'Topical antimicrobial ear drops, aural toilet and analgesia. Avoid systemic antibiotics unless infection extends beyond the canal.', medications: 'Ciprofloxacin or ofloxacin ear drops', reviewIn: 'After 1 week' },
      { approach: 'Medical', plan: 'Reassess diagnosis and adherence; ear wick if the canal is swollen; culture.', switchIf: 'No improvement after 48 - 72 hours' },
      { approach: 'Medical', plan: 'Systemic antibiotic for spread beyond the canal, diabetes or immunocompromise.', switchIf: 'Worsening symptoms' },
    ],
  },
  {
    match: /sudden/i, title: 'Sudden sensorineural hearing loss', ref: 'aao-ssnhl-2019',
    lines: [
      { approach: 'Medical', plan: 'Confirm sensorineural loss with audiometry; offer systemic corticosteroids within 2 weeks of onset after discussing risks.', reviewIn: 'After 1 week' },
      { approach: 'Medical', plan: 'Intratympanic steroid as salvage therapy within 2 to 6 weeks if recovery is incomplete.', switchIf: 'No improvement after 1 week' },
      { approach: 'Rehabilitation', plan: 'Hearing rehabilitation (hearing aid / implant assessment); MRI internal auditory canals for retrocochlear pathology.', switchIf: 'No improvement after 4 weeks' },
    ],
  },
  {
    match: /paroxysmal positional|bppv/i, title: 'Benign paroxysmal positional vertigo', ref: 'aao-bppv-2017',
    lines: [
      { approach: 'Medical', plan: 'Canalith repositioning (Epley manoeuvre) for posterior canal BPPV. Routine vestibular suppressants are not recommended.', reviewIn: 'After 1 month' },
      { approach: 'Rehabilitation', plan: 'Repeat repositioning and/or vestibular rehabilitation.', switchIf: 'No improvement after 1 month' },
      { approach: 'Referral', plan: 'Re-evaluate for other vestibular or central causes; refer.', switchIf: 'No improvement after 1 month' },
    ],
  },
  {
    match: /acute sinusitis|rhinosinusitis/i, title: 'Acute bacterial rhinosinusitis (adult)', ref: 'aao-sinusitis-2025',
    lines: [
      { approach: 'Medical', plan: 'Watchful waiting or amoxicillin (with or without clavulanate) for 5-10 days; saline irrigation and intranasal steroid for symptoms.', reviewIn: 'After 1 week' },
      { approach: 'Medical', plan: 'Change antibiotic if worse at any time or not improved by 7 days.', switchIf: 'No improvement after 1 week' },
      { approach: 'Referral', plan: 'Imaging (CT) and specialist endoscopic assessment for complications or recurrence.', switchIf: 'Recurrence' },
    ],
  },
  {
    match: /allergic rhinitis/i, title: 'Allergic rhinitis', ref: 'aao-ar-2015',
    lines: [
      { approach: 'Medical', plan: 'Intranasal corticosteroid spray; allergen avoidance.', medications: 'Mometasone or fluticasone nasal spray', reviewIn: 'After 1 month' },
      { approach: 'Medical', plan: 'Add oral second-generation antihistamine or intranasal antihistamine.', switchIf: 'No improvement after 4 weeks' },
      { approach: 'Referral', plan: 'Allergy testing and immunotherapy; inferior turbinate reduction for persistent obstruction.', switchIf: 'No improvement after 4 weeks' },
    ],
  },
  {
    match: /cerumen/i, title: 'Impacted cerumen', ref: 'aao-cerumen-2017',
    lines: [
      { approach: 'Medical', plan: 'Cerumenolytic drops for several days.', medications: 'Sodium bicarbonate ear drops', reviewIn: 'After 1 week' },
      { approach: 'Medical', plan: 'Ear irrigation (if the eardrum is known to be intact).', switchIf: 'No improvement after 1 week' },
      { approach: 'Surgical', plan: 'Manual removal under the microscope.', switchIf: 'No improvement after 1 week' },
    ],
  },
  {
    match: /epistaxis|nosebleed/i, title: 'Epistaxis', ref: 'aao-epistaxis-2020',
    lines: [
      { approach: 'Medical', plan: 'Firm sustained compression of the lower third of the nose for 5 minutes or longer; topical vasoconstrictor.', reviewIn: 'As needed (PRN)' },
      { approach: 'Medical', plan: 'Identify the bleeding site; nasal cautery or nasal packing.', switchIf: 'Worsening symptoms' },
      { approach: 'Surgical', plan: 'Endoscopic arterial ligation or embolisation for persistent bleeding.', switchIf: 'Recurrence' },
    ],
  },
]

// Returns the first template whose pattern matches any diagnosis text
function templateFor(diagnoses) {
  const text = Array.isArray(diagnoses) ? diagnoses.join(' | ') : String(diagnoses || '')
  return TEMPLATES.find((t) => t.match.test(text)) || null
}

const list = () => TEMPLATES.map((t) => ({ title: t.title, ref: t.ref, lines: t.lines }))

module.exports = { TEMPLATES, templateFor, list }
