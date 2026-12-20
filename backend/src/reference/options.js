// =========================================================
// options.js
// Starting suggestions for every dropdown in the system, by field id.
// These are suggestions, never limits: every dropdown also accepts a
// typed value, and typed values are remembered (option_values table)
// so the most used ones come first next time.
// =========================================================

const SIDE_NONE = ['None', 'Right', 'Left', 'Bilateral']

const OPTIONS = {
  // ---------- Personal data ----------
  sex: ['Male', 'Female'],
  maritalStatus: ['Single', 'Married', 'Divorced', 'Widowed', 'Child (not applicable)'],
  residence: [
    'Cairo', 'Giza', 'Alexandria', 'Qalyubia', 'Sharqia', 'Dakahlia', 'Gharbia', 'Monufia', 'Beheira', 'Kafr El Sheikh',
    'Damietta', 'Port Said', 'Ismailia', 'Suez', 'Faiyum', 'Beni Suef', 'Minya', 'Asyut', 'Sohag', 'Qena', 'Luxor',
    'Aswan', 'Red Sea', 'New Valley', 'Matrouh', 'North Sinai', 'South Sinai',
  ],
  occupation: [
    'Student', 'Child (pre-school)', 'Housewife', 'Office worker', 'Teacher', 'Engineer', 'Doctor / healthcare worker',
    'Factory worker (noise exposure)', 'Driver', 'Farmer', 'Construction worker', 'Military / police', 'Singer / voice professional',
    'Call-centre worker', 'Shop owner / sales', 'Retired', 'Unemployed', 'Swimmer / diver', 'Pilot / cabin crew',
  ],
  habits: [
    'Non-smoker', 'Cigarette smoker', 'Ex-smoker', 'Shisha (water-pipe) smoker', 'Passive smoker', 'Vaping / e-cigarettes',
    'Alcohol', 'Excess caffeine', 'Voice overuse', 'Headphone use (loud music)', 'Swimming', 'Cotton-bud ear cleaning',
  ],
  smokingIndex: ['0 (non-smoker)', '< 100', '100 - 199', '200 - 399', '400 - 599', '≥ 600'],
  payer: ['Self-pay', 'Insurance', 'Charity'],
  // When the payer is Insurance, the type is saved as "Insurance: <type>"
  insuranceType: ['Private insurance', 'Company contract', 'Universal Health Insurance', 'Syndicate'],
  urgentReason: ['Sudden hearing loss', 'Heavy nosebleed', 'Bleeding after surgery', 'Severe ear pain', 'High fever after surgery', 'Difficulty breathing or swallowing', 'Swelling of the face or neck'],
  language: ['Arabic', 'English', 'French'],
  bloodGroup: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'],

  // ---------- Child / guardian ----------
  guardianRelation: ['Mother', 'Father', 'Grandparent', 'Sibling (adult)', 'Legal guardian', 'Other relative'],
  guardianEducation: ['None', 'Primary', 'Preparatory', 'Secondary', 'University', 'Postgraduate'],
  schoolGrade: ['Not at school', 'Nursery', 'KG 1', 'KG 2', 'Primary 1-3', 'Primary 4-6', 'Preparatory', 'Secondary'],
  birthHistory: ['Full-term, normal delivery', 'Full-term, caesarean', 'Preterm', 'NICU admission', 'Neonatal jaundice (phototherapy)', 'Low birth weight', 'Unknown'],
  vaccinationStatus: ['Up to date (national schedule)', 'Incomplete', 'Unknown'],

  // ---------- History ----------
  complaint: [
    'Ear pain (otalgia)', 'Ear discharge (otorrhoea)', 'Hearing loss', 'Tinnitus', 'Vertigo / dizziness', 'Ear fullness', 'Itching in the ear',
    'Nasal obstruction', 'Nasal discharge (rhinorrhoea)', 'Nosebleed (epistaxis)', 'Sneezing', 'Loss of smell', 'Facial pain / pressure', 'Postnasal drip',
    'Sore throat', 'Painful swallowing (odynophagia)', 'Difficulty swallowing (dysphagia)', 'Hoarseness', 'Snoring', 'Mouth breathing',
    'Neck swelling', 'Foreign body', 'Chronic cough', 'Noisy breathing (stridor)', 'Facial weakness', 'Post-operative review',
  ],
  complaintDuration: ['1 day', '2 days', '3 days', '1 week', '2 weeks', '1 month', '3 months', '6 months', '1 year', 'Since childhood'],
  hpiPhrases: [
    'Sudden onset', 'Gradual onset', 'Progressive course', 'Intermittent course', 'Stationary course',
    'Right side', 'Left side', 'Both sides', 'Associated with fever', 'No fever', 'No discharge', 'No vertigo', 'No tinnitus',
    'Preceded by upper respiratory tract infection', 'Aggravated by lying down', 'Relieved by analgesics', 'Previous similar attacks',
    'Received antibiotics without improvement', 'History of trauma', 'No history of trauma', 'Worse in the morning', 'Seasonal variation',
  ],
  medicalProblems: [
    'None', 'Diabetes mellitus', 'Hypertension', 'Bronchial asthma', 'Ischaemic heart disease', 'Chronic kidney disease', 'Chronic liver disease',
    'Hypothyroidism', 'Hyperthyroidism', 'Bleeding disorder', 'Epilepsy', 'Gastro-oesophageal reflux', 'Immunodeficiency', 'Rheumatic fever', 'Allergic rhinitis', 'Pregnancy',
  ],
  previousOperationsUnrelated: ['None', 'Appendectomy', 'Caesarean section', 'Cholecystectomy', 'Hernia repair', 'Cardiac surgery', 'Orthopaedic surgery', 'Dental extraction'],
  previousOperationsRelated: [
    'None', 'Tonsillectomy', 'Adenoidectomy', 'Adenotonsillectomy', 'Septoplasty', 'Turbinate reduction', 'FESS (endoscopic sinus surgery)',
    'Myringotomy / ventilation tubes', 'Tympanoplasty', 'Mastoidectomy', 'Stapedotomy', 'Microlaryngoscopy', 'Thyroidectomy', 'Parotidectomy', 'Rhinoplasty',
  ],
  familyHistory: ['None', 'Hearing loss', 'Allergy / atopy', 'Diabetes mellitus', 'Hypertension', 'Malignancy', 'Bleeding disorder', 'Otosclerosis', 'Consanguinity'],

  // ---------- Ear examination (per side) ----------
  earSwelling: ['None', 'Pre-auricular', 'Post-auricular', 'Mastoid', 'Pinna', 'External canal', 'Infra-auricular'],
  earTenderness: ['None', 'Tragal tenderness', 'Mastoid tenderness', 'Pinna tenderness', 'Canal tenderness'],
  earDischarge: ['None', 'Mucoid', 'Mucopurulent', 'Purulent', 'Serous', 'Blood-stained', 'Foul-smelling', 'Fungal debris', 'CSF-like'],
  rinne: ['Positive (AC > BC)', 'Negative (BC > AC)', 'False negative', 'Equivocal', 'Not done'],
  weber: ['Central', 'Lateralised to right', 'Lateralised to left', 'Not done'],
  fistula: ['Negative', 'Positive', 'Not done'],
  earDeformity: ['None', 'Microtia', 'Bat ear', 'Cauliflower ear', 'Pre-auricular sinus', 'Canal atresia', 'Accessory auricle'],
  battleSign: ['Absent', 'Present'],
  facialPalsy: ['None', 'House-Brackmann II', 'House-Brackmann III', 'House-Brackmann IV', 'House-Brackmann V', 'House-Brackmann VI'],
  earOthers: ['Wax', 'Intact TM', 'Retracted TM', 'Central perforation', 'Marginal perforation', 'Attic retraction / cholesteatoma', 'Fluid level behind TM', 'Bulging TM', 'Grommet in place', 'Foreign body'],

  // ---------- Vestibular ----------
  romberg: ['Negative', 'Positive, sways to right', 'Positive, sways to left', 'Positive, non-lateralising', 'Not done'],
  dixHallpike: ['Negative', 'Positive right', 'Positive left', 'Positive bilateral', 'Not done'],
  highSteppage: ['Absent', 'Present'],
  headShaking: ['No nystagmus', 'Nystagmus beating right', 'Nystagmus beating left', 'Not done'],
  headThrust: ['Normal', 'Catch-up saccade on right', 'Catch-up saccade on left', 'Not done'],
  caloric: ['Normal', 'Right canal paresis', 'Left canal paresis', 'Bilateral weakness', 'Not done'],
  vestibularOthers: ['Spontaneous nystagmus', 'Gaze-evoked nystagmus', 'Unterberger positive', 'Abnormal gait'],

  // ---------- Nose (per side) ----------
  septum: ['Central', 'Deviated (C-shaped)', 'S-shaped deviation', 'Septal spur', 'Caudal dislocation', 'Septal perforation', 'Septal haematoma'],
  inferiorTurbinate: ['Normal', 'Hypertrophied', 'Congested', 'Pale / bluish (allergic)', 'Atrophic', 'Shrinks with decongestant'],
  bleeders: ['None', "Little's area", 'Prominent vessels', 'Posterior bleeding', 'Active bleeding'],
  noseDischarge: ['None', 'Watery', 'Mucoid', 'Mucopurulent', 'Purulent', 'Blood-stained', 'Crusts'],
  polypGrade: ['Grade 0 (none)', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4'],
  noseMass: ['None', 'Polypoidal mass', 'Unilateral mass', 'Vascular mass', 'Foreign body'],
  eye: ['Normal', 'Periorbital oedema', 'Proptosis', 'Chemosis', 'Restricted eye movement', 'Epiphora'],
  nasopharynx: ['Normal', 'Adenoid hypertrophy', 'Nasopharyngeal mass', 'Not visualised'],
  externalNoseDeformity: ['None', 'Deviated nose', 'Saddle nose', 'Dorsal hump', 'Broad nasal base', 'Old fracture'],
  noseEdema: ['None', 'Mucosal oedema', 'External nasal oedema', 'Septal swelling'],

  // ---------- Oropharynx ----------
  tonsils: ['Grade 0 (removed)', 'Grade 1 (< 25%)', 'Grade 2 (25 - 50%)', 'Grade 3 (50 - 75%)', 'Grade 4 (> 75%)', 'Congested', 'Exudate', 'Peritonsillar bulge'],
  adenoid: ['Not assessed', 'Not enlarged', 'Mildly enlarged', 'Moderately enlarged', 'Obstructive'],
  softPalate: ['Normal', 'Long / low-lying', 'Congested', 'Cleft', 'Submucous cleft', 'Bulging (peritonsillar)'],
  uvula: ['Normal', 'Elongated', 'Bifid', 'Oedematous', 'Deviated'],
  tongue: ['Normal', 'Coated', 'Ulcer', 'Mass', 'Macroglossia', 'Tongue-tie', 'Leukoplakia'],
  sublingual: ['Normal', 'Ranula', 'Swelling', 'Salivary stone', 'Ulcer'],
  buccalMucosa: ['Normal', 'Ulcer', 'Leukoplakia', 'Lichen planus', 'Submucous fibrosis', 'Candidiasis'],
  refluxSigns: ['None', 'Posterior pharyngeal wall cobblestoning', 'Interarytenoid oedema', 'Posterior commissure hypertrophy', 'Laryngeal erythema'],
  mallampati: ['Class I', 'Class II', 'Class III', 'Class IV'],

  // ---------- Larynx, head and neck ----------
  lymphNode: ['Not palpable', 'Level I enlarged', 'Level II enlarged', 'Level III enlarged', 'Level IV enlarged', 'Level V enlarged', 'Level VI enlarged', 'Supraclavicular enlarged', 'Tender / reactive'],
  neckSwelling: ['None', 'Midline', 'Lateral', 'Cystic', 'Firm', 'Hard / fixed', 'Pulsatile', 'Moves with swallowing'],
  mouresSign: ['Present (normal laryngeal crepitus)', 'Absent'],
  thyroid: ['Normal', 'Diffuse enlargement', 'Single nodule', 'Multinodular', 'Retrosternal extension', 'Tender'],
  parotid: ['Normal', 'Swelling right', 'Swelling left', 'Bilateral swelling', 'Tender', 'Mass'],
  submandibular: ['Normal', 'Swelling right', 'Swelling left', 'Bilateral swelling', 'Stone palpable', 'Tender'],
  indirectLaryngoscopy: [
    'Normal mobile cords', 'Vocal cord nodules', 'Vocal cord polyp', 'Reinke oedema', 'Right cord paralysis', 'Left cord paralysis',
    'Leukoplakia', 'Laryngeal mass', 'Laryngeal oedema', 'Not tolerated', 'Not done',
  ],
  laryngealOthers: ['Stridor', 'Tracheostomy', 'Laryngeal crepitus absent', 'Tracheal deviation'],

  // ---------- Investigations ----------
  investigations: [
    'Pure-tone audiometry', 'Tympanometry', 'Acoustic reflexes', 'Speech audiometry', 'OAE (otoacoustic emissions)', 'ABR (auditory brainstem response)',
    'VNG / ENG', 'CT paranasal sinuses', 'CT temporal bone', 'MRI internal auditory canal', 'MRI brain', 'Plain X-ray nasopharynx (lateral)',
    'Diagnostic nasal endoscopy', 'Flexible laryngoscopy', 'Videostroboscopy', 'Sleep study (polysomnography)', 'Neck ultrasound', 'Fine-needle aspiration',
    'CBC', 'Coagulation profile (PT, PTT, INR)', 'Fasting blood glucose', 'HbA1c', 'Thyroid function', 'ESR / CRP', 'Ear swab culture', 'Throat swab culture', 'Allergy testing',
  ],
  investigationResults: ['Normal', 'Pending', 'Conductive hearing loss', 'Sensorineural hearing loss', 'Mixed hearing loss', 'Type A tympanogram', 'Type B tympanogram', 'Type C tympanogram',
    'Mucosal thickening', 'Opacified sinuses', 'Polyps seen', 'Anaemia', 'Raised inflammatory markers'],

  // ---------- Plan ----------
  treatment: [
    'Reassurance and observation', 'Watchful waiting', 'Oral antibiotic', 'Topical ear drops', 'Aural toilet', 'Ear wax removal', 'Nasal steroid spray',
    'Saline nasal irrigation', 'Oral antihistamine', 'Short course oral steroid', 'Analgesics', 'Proton pump inhibitor', 'Voice therapy',
    'Vestibular rehabilitation', 'Epley manoeuvre', 'Hearing aid fitting', 'Allergen avoidance', 'Refer for surgery',
  ],
  followUp: ['After 3 days', 'After 1 week', 'After 2 weeks', 'After 1 month', 'After 3 months', 'With investigation results', 'As needed (PRN)', 'Post-operative day 7'],
  operationNeeded: [
    'None', 'Tonsillectomy', 'Adenoidectomy', 'Adenotonsillectomy', 'Myringotomy with ventilation tubes', 'Tympanoplasty', 'Mastoidectomy',
    'Septoplasty', 'Inferior turbinate reduction', 'FESS (endoscopic sinus surgery)', 'Polypectomy', 'Microlaryngeal surgery', 'Thyroidectomy', 'Excision biopsy',
  ],
  operativeData: ['Uneventful', 'Under general anaesthesia', 'Under local anaesthesia', 'Day-case', 'Haemostasis secured', 'Specimen sent for histopathology', 'Nasal packs inserted', 'Splints inserted'],
  visitProgress: ['Improved', 'Much improved', 'No change', 'Worse', 'Resolved', 'Complication', 'Needs investigation', 'Needs surgery'],

  // ---------- Treatment plan lines ----------
  treatmentApproach: ['Medical', 'Surgical', 'Watchful waiting', 'Rehabilitation', 'Referral', 'Combined'],
  treatmentStatus: ['Planned', 'Active', 'Completed', 'Failed', 'Not needed'],
  switchCriteria: ['No improvement after 48 - 72 hours', 'No improvement after 1 week', 'No improvement after 4 weeks', 'Persistent effusion after 3 months', 'Recurrence', 'Side effects', 'Worsening symptoms', 'Patient preference'],

  // ---------- Prescription ----------
  dose: ['1 tablet', '2 tablets', '1 capsule', '½ tablet', '2.5 ml', '5 ml', '7.5 ml', '10 ml', '1 spray', '2 sprays', '3 drops', '4 drops', '5 drops', '1 sachet', '1 ampoule'],
  route: ['Oral', 'Nasal', 'Otic (ear)', 'Topical', 'Ophthalmic', 'Inhalation', 'Intramuscular', 'Intravenous', 'Gargle / mouthwash', 'Sublingual'],
  frequency: ['Once daily', 'Twice daily', 'Three times daily', 'Four times daily', 'Every 6 hours', 'Every 8 hours', 'Every 12 hours', 'At night', 'In the morning', 'As needed (PRN)', 'Single dose'],
  duration: ['1 day', '3 days', '5 days', '7 days', '10 days', '14 days', '3 weeks', '1 month', '3 months', 'Until review', 'Continuous'],
  instructions: [
    'After meals', 'Before meals', 'With plenty of water', 'Shake well before use', 'In the right ear', 'In the left ear', 'In both ears',
    'In each nostril', 'Complete the full course', 'Avoid driving if drowsy', 'Keep in the fridge', 'Lie on the side for 5 minutes after drops', 'Rinse mouth after use',
  ],
  advice: [
    'Keep the ear dry', 'Avoid cotton buds', 'Saline nasal wash twice daily', 'Cold soft food', 'Drink plenty of fluids', 'Voice rest',
    'Avoid nose blowing for 1 week', 'Sleep with head raised', 'Return immediately if bleeding or high fever', 'Avoid smoking',
  ],

  // ---------- Allergies and medicines ----------
  allergyType: ['Drug', 'Food', 'Environment', 'Latex', 'Contrast'],
  allergen: ['Penicillin', 'Amoxicillin', 'Cephalosporins', 'Sulfonamides', 'Aspirin', 'NSAIDs', 'Codeine', 'Macrolides', 'Latex', 'Iodine contrast', 'Dust mites', 'Pollen', 'Animal dander', 'Seafood', 'Eggs', 'Peanuts', 'Milk'],
  allergyReaction: ['Rash', 'Urticaria', 'Angioedema', 'Anaphylaxis', 'Bronchospasm', 'Sneezing / nasal blockage', 'Itching', 'Gastrointestinal upset', 'Unknown'],
  allergySeverity: ['Mild', 'Moderate', 'Severe', 'Life-threatening'],
  medicationStatus: ['Continue', 'Changed', 'Stopped', 'Completed'],

  // ---------- Appointments ----------
  visitType: ['New consultation', 'Follow-up', 'Hearing test', 'Post-operative review', 'Ear cleaning', 'Results review', 'Urgent'],
  appointmentReason: ['Ear', 'Nose', 'Throat', 'Hearing', 'Voice', 'Balance', 'Child, post-op', 'Neck swelling', 'Sleep / snoring'],
  appointmentStatus: ['Requested', 'Booked', 'Checked in', 'Waiting', 'In visit', 'Completed', 'Cancelled', 'No-show'],
  appointmentFlag: ['', 'Urgent', 'Referral in', 'Insurance', 'No-show risk', 'Interpreter needed', 'Wheelchair'],
  room: ['Room 1', 'Room 2', 'Procedure room', 'Audiology booth'],
  cancelReason: ['Patient request', 'Doctor unavailable', 'Rescheduled', 'Duplicate booking', 'No show', 'Clinic closed'],

  // ---------- Follow-up programs ----------
  followupProgram: ['Post-tonsillectomy', 'Post-adenoidectomy', 'Post-septoplasty', 'Post-FESS', 'Post-tympanoplasty', 'Sudden hearing loss', 'Ear infection', 'Epistaxis', 'Vertigo'],

  // ---------- Referrals ----------
  referralCounterpart: ['Audiology centre', 'Cochlear implant centre', 'Speech and language therapy', 'Allergy clinic', 'Neurology', 'Ophthalmology', 'Endocrinology', 'Oncology', 'Paediatrics', 'Radiology', 'Family medicine'],
  referralReason: ['Full audiological assessment', 'Cochlear implant assessment', 'Voice therapy', 'Allergy testing', 'Imaging', 'Second opinion', 'Further management'],
  referralStatus: ['Draft', 'Sent', 'Appointment made', 'Completed', 'Letter scanned', 'Booked'],

  // ---------- Documents ----------
  documentType: ['Medicine box', 'Prescription', 'Referral letter', 'Lab report', 'Radiology report', 'Insurance card', 'Handwritten note', 'Consent form', 'Endoscopy picture', 'Audiogram scan', 'Other'],

  // ---------- Users ----------
  staffTitle: ['ENT consultant', 'ENT specialist', 'Resident', 'Audiologist', 'Nurse', 'Assistant / nurse', 'Receptionist', 'Clinic manager', 'IT administrator'],

  // ---------- Notes (so every free-text box also has suggestions) ----------
  appointmentNotes: [
    'Bring previous audiogram', 'Bring previous CT / imaging', 'Bring current medicines', 'Needs Arabic interpreter', 'Wheelchair access needed',
    'Child: parent to attend', 'Fasting not required', 'Hearing test before the consultation', 'Insurance approval pending', 'Called to confirm',
    'Asked for a morning slot', 'Follow-up after antibiotics', 'Post-operative review', 'Urgent: sudden hearing loss',
  ],
  patientNotes: [
    'Prefers Arabic', 'Prefers phone contact', 'Prefers WhatsApp messages', 'Hearing impaired: speak clearly / write', 'Anxious patient',
    'Needle phobia', 'Wheelchair user', 'Child: parent consent required', 'Insurance card on file', 'Referred by family doctor', 'VIP / staff family',
  ],
  surgeryNotes: [
    'Bring all imaging and lab results', 'Arrive 2 hours before the operation', 'Stop aspirin 7 days before unless your heart doctor says otherwise',
    'A family member must take you home', 'No make-up, nail polish or jewellery', 'Wear loose, comfortable clothes',
    'Tell us if you develop a cold or fever before the operation', 'Bring your insurance approval',
  ],
  surgeryInstruction: [
    'No solid food 6 hours before the operation', 'Clear fluids allowed until 2 hours before', 'Breast milk allowed until 4 hours before (infants)',
    'Take your usual morning medicines with a sip of water', 'Shower the night before', 'Remove contact lenses and dentures',
    'Bring your medicines list', 'Sign the consent form at admission', 'Keep the ear dry after the operation', 'Do not blow your nose for 1 week',
    'Soft cold food for the first days after tonsillectomy', 'Avoid heavy lifting for 2 weeks',
  ],
}

// Fields that share a list with another field
const ALIASES = {
  earSwellingRight: 'earSwelling', earSwellingLeft: 'earSwelling',
}

function optionsFor(field) {
  return OPTIONS[field] || OPTIONS[ALIASES[field]] || []
}

module.exports = { OPTIONS, optionsFor, SIDE_NONE }
