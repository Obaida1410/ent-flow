// =========================================================
// clinicalReferences.js
// The published guidelines the system's rules and texts are based on.
// Every rule, hint or instruction that cites a reference uses an id
// from this list, so the documentation can show which source supports
// which feature. See docs for the verification status of each item.
// =========================================================

const REFERENCES = {
  'aao-ome-2016': {
    title: 'Clinical Practice Guideline: Otitis Media with Effusion (Update)',
    authors: 'Rosenfeld RM, Shin JJ, Schwartz SR, et al.',
    year: 2016, journal: 'Otolaryngology-Head and Neck Surgery 154(1 Suppl):S1-S41',
    doi: '10.1177/0194599815623467', pmid: '26832942',
    usedFor: ['Decision support: OME watchful waiting and audiometry hint', 'Treatment plan template: otitis media with effusion'],
  },
  'aap-aom-2013': {
    title: 'The Diagnosis and Management of Acute Otitis Media',
    authors: 'Lieberthal AS, Carroll AE, Chonmaitree T, et al.',
    year: 2013, journal: 'Pediatrics 131(3):e964-e999',
    doi: '10.1542/peds.2012-3488', pmid: '23439909',
    usedFor: ['Treatment plan template: acute otitis media (first and second line)'],
  },
  'aao-aoe-2014': {
    title: 'Clinical Practice Guideline: Acute Otitis Externa',
    authors: 'Rosenfeld RM, Schwartz SR, Cannon CR, et al.',
    year: 2014, journal: 'Otolaryngology-Head and Neck Surgery 150(1 Suppl):S1-S24',
    doi: '10.1177/0194599813517083', pmid: '24491310',
    usedFor: ['Treatment plan template: acute otitis externa (topical drops first line)'],
  },
  'aao-ssnhl-2019': {
    title: 'Clinical Practice Guideline: Sudden Hearing Loss (Update)',
    authors: 'Chandrasekhar SS, Tsai Do BS, Schwartz SR, et al.',
    year: 2019, journal: 'Otolaryngology-Head and Neck Surgery 161(1_suppl):S1-S45',
    doi: '10.1177/0194599819859885', pmid: '31369359',
    usedFor: ['Patient app: urgent sudden hearing loss button', 'Decision support red flag: sudden hearing loss', 'Follow-up program: sudden hearing loss'],
  },
  'aao-bppv-2017': {
    title: 'Clinical Practice Guideline: Benign Paroxysmal Positional Vertigo (Update)',
    authors: 'Bhattacharyya N, Gubbels SP, Schwartz SR, et al.',
    year: 2017, journal: 'Otolaryngology-Head and Neck Surgery 156(3_suppl):S1-S47',
    doi: '10.1177/0194599816689667', pmid: '28248609',
    usedFor: ['Treatment plan template: BPPV (repositioning manoeuvre first line)'],
  },
  'aao-sinusitis-2015': {
    title: 'Clinical Practice Guideline (Update): Adult Sinusitis',
    authors: 'Rosenfeld RM, Piccirillo JF, Chandrasekhar SS, et al.',
    year: 2015, journal: 'Otolaryngology-Head and Neck Surgery 152(2 Suppl):S1-S39',
    doi: '10.1177/0194599815572097', pmid: '25832968',
    usedFor: ['Treatment plan template: acute bacterial rhinosinusitis'],
  },
  'aao-ar-2015': {
    title: 'Clinical Practice Guideline: Allergic Rhinitis',
    authors: 'Seidman MD, Gurgel RK, Lin SY, et al.',
    year: 2015, journal: 'Otolaryngology-Head and Neck Surgery 152(1 Suppl):S1-S43',
    doi: '10.1177/0194599814561600', pmid: '25644617',
    usedFor: ['Treatment plan template: allergic rhinitis (intranasal steroid first line)'],
  },
  'aao-tonsillectomy-2019': {
    title: 'Clinical Practice Guideline: Tonsillectomy in Children (Update)',
    authors: 'Mitchell RB, Archer SM, Ishman SL, et al.',
    year: 2019, journal: 'Otolaryngology-Head and Neck Surgery 160(1_suppl):S1-S42',
    doi: '10.1177/0194599818801757', pmid: '30798778',
    usedFor: ['Before your surgery: tonsillectomy instructions', 'Prescription check: codeine in children under 12', 'Follow-up: post-tonsillectomy bleeding red flag'],
  },
  'aao-dysphonia-2018': {
    title: 'Clinical Practice Guideline: Hoarseness (Dysphonia) (Update)',
    authors: 'Stachler RJ, Francis DO, Schwartz SR, et al.',
    year: 2018, journal: 'Otolaryngology-Head and Neck Surgery 158(1_suppl):S1-S42',
    doi: '10.1177/0194599817751030', pmid: '29494321',
    usedFor: ['Decision support red flag: hoarseness over 4 weeks needs laryngoscopy'],
  },
  'aao-cerumen-2017': {
    title: 'Clinical Practice Guideline (Update): Earwax (Cerumen Impaction)',
    authors: 'Schwartz SR, Magit AE, Rosenfeld RM, et al.',
    year: 2017, journal: 'Otolaryngology-Head and Neck Surgery 156(1_suppl):S1-S29',
    doi: '10.1177/0194599816671491', pmid: '28045591',
    usedFor: ['Treatment plan template: impacted cerumen'],
  },
  'aao-epistaxis-2020': {
    title: 'Clinical Practice Guideline: Nosebleed (Epistaxis)',
    authors: 'Tunkel DE, Anne S, Payne SC, et al.',
    year: 2020, journal: 'Otolaryngology-Head and Neck Surgery 162(1_suppl):S1-S38',
    doi: '10.1177/0194599819890327', pmid: '31910111',
    usedFor: ['Treatment plan template: epistaxis', 'Before your surgery: bleeding warning signs'],
  },
  'asa-fasting-2023': {
    title: '2023 American Society of Anesthesiologists Practice Guidelines for Preoperative Fasting: Carbohydrate-containing Clear Liquids with or without Protein, Chewing Gum, and Pediatric Fasting Duration-A Modular Update of the 2017 American Society of Anesthesiologists Practice Guidelines for Preoperative Fasting',
    note: 'The 2023 update keeps the 2017 fasting times for solids, milk and breast milk unchanged; clear liquids until 2 hours before.',
    authors: 'Joshi GP, Abdelmalak BB, Weigel WA, et al.',
    year: 2023, journal: 'Anesthesiology 138(2):132-151',
    doi: '10.1097/ALN.0000000000004381', pmid: '36629465',
    usedFor: ['Before your surgery: fasting times'],
  },
  'mallampati-1985': {
    title: 'A clinical sign to predict difficult tracheal intubation: a prospective study',
    authors: 'Mallampati SR, Gatt SP, Gugino LD, et al.',
    year: 1985, journal: 'Canadian Anaesthetists Society Journal 32(4):429-434',
    doi: '10.1007/BF03011357', pmid: '4027773',
    usedFor: ['Medical sheet: Mallampati classification field'],
  },
  'who-hearing-2021': {
    title: 'World report on hearing',
    authors: 'World Health Organization',
    year: 2021, journal: 'Geneva: WHO. ISBN 978-92-4-002048-1',
    url: 'https://www.who.int/publications/i/item/9789240020481',
    usedFor: ['Hearing tools: hearing loss grades from the pure-tone average'],
  },
  'brodsky-1989': {
    title: 'Modern assessment of tonsils and adenoids',
    authors: 'Brodsky L.',
    year: 1989, journal: 'Pediatric Clinics of North America 36(6):1551-1569',
    doi: '10.1016/s0031-3955(16)36806-7', pmid: '2685730',
    usedFor: ['Medical sheet: tonsil size grades 0 to 4'],
  },
  'house-brackmann-1985': {
    title: 'Facial nerve grading system',
    authors: 'House JW, Brackmann DE.',
    year: 1985, journal: 'Otolaryngology-Head and Neck Surgery 93(2):146-147',
    doi: '10.1177/019459988509300202', pmid: '3921901',
    usedFor: ['Medical sheet: facial palsy grades'],
  },
}

const linkFor = (ref) => (ref.doi ? `https://doi.org/${ref.doi}` : ref.url)

module.exports = { REFERENCES, linkFor }
