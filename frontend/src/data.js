// =========================================================
// data.js
// Fixed UI reference data for the examination pictures (areas, views,
// finding and location lists). Patient data is NOT here: it comes from
// the backend API.
// =========================================================

// Colors the doctor marks findings with on the anatomy pictures
export const findingCategories = [
  { id: 'normal', label: 'Normal', color: '#16a34a' },
  { id: 'abnormal', label: 'Abnormal', color: '#e5484d' },
  { id: 'swelling', label: 'Swelling', color: '#f59e0b' },
  { id: 'lesion', label: 'Lesion / mass', color: '#8b5cf6' },
  { id: 'other', label: 'Other', color: '#2f74d6' },
]

// The three examination areas the doctor can choose in the consultation.
// Pictures live in public/anatomy. "width" is how wide each picture is drawn.
export const examRegions = [
  {
    id: 'ear',
    label: 'Ear',
    icon: '/icons/ear.png',
    hint: 'Outer ears and eardrums (otoscope)',
    views: [
      { id: 'ear-right', label: 'Right ear', img: '/anatomy/ear-right.png', width: 210 },
      { id: 'ear-left', label: 'Left ear', img: '/anatomy/ear-left.png', width: 210 },
      { id: 'tm-right', label: 'Right TM (otoscope)', img: '/anatomy/tm-right.png', width: 150 },
      { id: 'tm-left', label: 'Left TM (otoscope)', img: '/anatomy/tm-left.png', width: 150 },
    ],
    findings: ['Normal', 'Wax (cerumen)', 'Tympanic membrane perforation', 'Retracted tympanic membrane', 'Middle ear effusion', 'Otitis externa', 'Discharge', 'Foreign body'],
    locations: [
      'Right ear, helix', 'Right ear, external canal', 'Right TM, anterior inferior quadrant', 'Right TM, posterior superior quadrant',
      'Left ear, helix', 'Left ear, external canal', 'Left TM, anterior inferior quadrant', 'Left TM, posterior superior quadrant',
      'Mastoid area',
    ],
  },
  {
    id: 'nose',
    label: 'Nose & sinus',
    icon: '/icons/head.png',
    hint: 'Nasal cavity, turbinates, septum and sinuses',
    views: [
      { id: 'nose-anterior', label: 'Anterior view', img: '/anatomy/nose-anterior.png', width: 400 },
      { id: 'nose-sagittal', label: 'Sagittal view (right side)', img: '/anatomy/nose-sagittal.png', width: 370 },
    ],
    findings: ['Normal', 'Mucosal erythema', 'Turbinate hypertrophy', 'Septal deviation', 'Nasal polyp', 'Discharge', 'Crusting', 'Bleeding point'],
    locations: [
      'Nasal cavity, inferior turbinate (right)', 'Nasal cavity, inferior turbinate (left)', 'Middle turbinate (right)', 'Middle turbinate (left)',
      'Nasal septum', 'Maxillary sinus', 'Frontal sinus', 'Ethmoid sinus', 'Sphenoid sinus', 'Nasopharynx',
    ],
  },
  {
    id: 'throat',
    label: 'Throat & larynx',
    icon: '/icons/mouth.png',
    hint: 'Oral cavity, oropharynx, tonsils and vocal cords',
    views: [
      { id: 'oral-cavity', label: 'Oral cavity (anterior)', img: '/anatomy/oral-cavity.png', width: 245 },
      { id: 'oropharynx', label: 'Oropharynx (posterior)', img: '/anatomy/oropharynx.png', width: 250 },
      { id: 'larynx', label: 'Larynx (from above)', img: '/anatomy/larynx.png', width: 300 },
    ],
    findings: ['Normal', 'Tonsillar hypertrophy', 'Tonsillar exudate', 'Pharyngeal erythema', 'Vocal cord nodule', 'Vocal cord paralysis', 'Leukoplakia', 'Ulcer'],
    locations: [
      'Hard palate', 'Soft palate', 'Uvula', 'Tonsil (right)', 'Tonsil (left)', 'Tongue', 'Posterior pharyngeal wall',
      'Epiglottis', 'True vocal cord (right)', 'True vocal cord (left)', 'False cord',
    ],
  },
]
