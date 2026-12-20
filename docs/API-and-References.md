# ENT Flow v2.6: APIs and references

Three lists:

1. **External services**: APIs the system calls outside itself.
2. **The system's own API**: all 136 routes of the backend, with why each one exists and where it is in the code.
3. **References**: the clinical guidelines and papers behind the clinical content, and the news-page sources.

---

## 1. External services (outside APIs)

| # | Service | Why it is used | Where in the code | Setting / key |
|---|---|---|---|---|
| 1 | **Google Gemini API** (`generativelanguage.googleapis.com/v1beta`), model `gemini-3.5-flash-lite`, fallback `gemma-4-26b-a4b-it` | Visit summaries, decision support, reading handwriting (OSR), autocomplete while typing, help chatbot | `backend/src/config.js` (ai), `backend/src/services/aiService.js`, `summaryService.js`, `decisionSupportService.js`, `suggestService.js`, `chatService.js` | `GEMINI_API_KEY` (without it, template mode) |
| 2 | **openFDA Drugs@FDA** (`api.fda.gov/drug/drugsfda.json`) | Drug search: official drug names and forms | `backend/src/config.js` (drugs), `backend/src/services/drugService.js` | `OPENFDA_API_KEY` (optional) |
| 3 | **DrugBank Clinical API** (`api.drugbank.com/v1`) | Drug interactions (paid licence; off unless a key is set) | `backend/src/config.js`, `backend/src/services/drugService.js` | `DRUGBANK_API_KEY` |
| 4 | **Tesseract.js** + language files from `tessdata.projectnaptha.com/4.0.0` | OCR: reading printed scanned papers (English + Arabic). The files are downloaded once and kept in `data/tessdata` | `backend/src/services/ocrService.js`, `backend/src/config.js` (ocr) | `OCR_LANGUAGES`, `OCR_LANG_PATH` |
| 5 | **Web Speech API** (in the browser, Chrome / Edge) | Speech to text: the consultation transcript and the microphone button on text fields | `frontend/src/components/consultation/TranscriptPanel.jsx`, `frontend/src/components/fields.jsx` | none |
| 6 | **WhatsApp link** (`wa.me`) and **SMS link** (`sms:`) | Reception sends appointment reminders from their own phone | `frontend/src/pages/reception/FrontDeskCards.jsx` | none |
| 7 | **E-mail link** (`mailto:`) | Admin sends the purchase order to the supplier | `frontend/src/pages/admin/AdminCards.jsx` | supplier e-mail in clinic settings |
| 8 | **QR code** (npm `qrcode`, runs in the browser) | QR on the printed prescription opens the pharmacy check page | `frontend/src/components/RxQr.jsx` | none |
| 9 | **HL7 FHIR R4** (format, not a server) | Prescription export a pharmacy system can import; visit export | `backend/src/services/pharmacyService.js`, `frontend/src/components/schedule/fhirBundle.js` | none |
| 10 | **Google Fonts** (`fonts.googleapis.com`) | The "Plus Jakarta Sans" font of the website | `frontend/index.html` | none |
| 11 | **Railway** (`backend-production-19ac3533.up.railway.app`) | Hosts the backend and the database disk | `frontend/vercel.json`, `Dockerfile`, `.railwayignore` | Railway variables |
| 12 | **Vercel** (`ent-flow-clinic.vercel.app`) | Hosts the website and forwards `/api` to Railway | `frontend/vercel.json` | Vercel project |

---

## 2. The system's own API (136 routes)

All addresses start with `/api`. "Permission" is what the role must have (see `backend/src/auth/permissions.js`). "Where" is file:line under `backend/src/routes/`.

### Sign-in (public or own session)
| Method | Address | Why | Where |
|---|---|---|---|
| POST | /api/auth/login | Sign in (rate limited per IP; account locks after 5 wrong tries) | auth.js:41 |
| POST | /api/auth/refresh | New access token from the secure cookie | auth.js:45 |
| POST | /api/auth/logout | Sign out | auth.js:54 |
| GET | /api/auth/me | Who is signed in | auth.js:69 |
| POST | /api/auth/change-password | Change own password | auth.js:73 |
| POST | /api/auth/register-patient | Patient / parent creates an app account | auth.js:78 |

### Public pharmacy check (no sign-in, rate limited)
| Method | Address | Why | Where |
|---|---|---|---|
| GET | /api/public/rx/:token | Pharmacy opens the prescription from the QR code | public.js:18 |
| GET | /api/public/rx/:token/fhir | Same prescription as FHIR R4 | public.js:19 |
| POST | /api/public/rx/:token/dispense | Pharmacy marks it dispensed (once only) | public.js:23 |

### Admin
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/admin/users | users:read | List staff accounts | admin.js:16 |
| POST | /api/admin/users | users:write | Create a staff account | admin.js:17 |
| PATCH | /api/admin/users/:id | users:write | Edit / deactivate an account | admin.js:18 |
| POST | /api/admin/users/:id/reset-password | users:write | Reset a password | admin.js:19 |
| GET | /api/admin/roles | users:read | Roles and their permissions | admin.js:20 |
| GET | /api/admin/audit | audit:read | Audit log (read only) | admin.js:25 |
| GET | /api/admin/audit/actions | audit:read | Action names for the filter | admin.js:26 |
| GET | /api/admin/audit/export | audit:read | Download the audit log | admin.js:27 |
| GET | /api/admin/audit/:eventId | audit:read | One audit event | admin.js:34 |
| GET | /api/admin/overview | reports:read | Admin overview (visits, income, stock alerts with prices) | admin.js:41 |

### Patient / parent app
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/me/overview | own:read | Everything for the patient home screen | me.js:21 |
| POST | /api/me/patients/:patientId/checkins/:followupId | own:checkin | Daily follow-up check-in | me.js:42 |
| POST | /api/me/patients/:patientId/intake | own:intake | Fill the intake form before the visit | me.js:49 |
| POST | /api/me/patients/:patientId/urgent | own:urgent | Urgent request (reason list or own words) | me.js:54 |
| GET | /api/me/slots | own:book | Busy times on a day (no names) | me.js:61 |
| POST | /api/me/patients/:patientId/appointments | own:book | Book an appointment (waits for reception to confirm) | me.js:73 |
| POST | /api/me/patients/:patientId/appointments/:id/cancel | own:book | Cancel own appointment | me.js:92 |
| PATCH | /api/me/patients/:patientId/profile | own:profile | Update own details (not date of birth or sex) | me.js:104 |
| GET | /api/me/pharmacies | own:read | List partner pharmacies | me.js:112 |
| POST | /api/me/prescriptions/:id/send | own:read | Send a prescription to a partner pharmacy | me.js:113 |
| PATCH | /api/me/surgery-preps/:id | own:read | Tick the "before your surgery" checklist | me.js:119 |
| GET | /api/me/documents/:id/file | own:read | Open own document | me.js:125 |
| GET | /api/me/prescriptions/:id | own:read | Open own prescription (with QR) | me.js:133 |

### Lists, reference data, AI help
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/options/:field | options:read | Dropdown choices | general.js:32 |
| POST | /api/options/:field | options:read | Add a new choice to a dropdown | general.js:33 |
| POST | /api/ai/suggest | options:read | AI autocomplete while typing (90 a minute max) | general.js:39 |
| GET | /api/reference/sheet | options:read | The medical history sheet layout | general.js:40 |
| GET | /api/reference/lists | options:read | All reference lists | general.js:41 |
| GET | /api/reference/treatment-templates | options:read | Treatment templates per diagnosis | general.js:42 |
| GET | /api/reference/surgery-procedures | options:read | Procedures for "before your surgery" | general.js:43 |
| GET | /api/reference/clinical-references | options:read | The guideline list with links | general.js:44 |
| GET | /api/drugs/search | drugs:search | Drug search (Egyptian brands first, then catalogue, openFDA) | general.js:49 |
| POST | /api/help/chat | help:chat | Help chatbot | general.js:90 |
| GET | /api/status/services | signed in | Which outside services are set up (no secrets) | general.js:93 |

### Appointments, queue, front desk
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/appointments | appointments:read | Schedule | general.js:52 |
| POST | /api/appointments | appointments:write | Reception books an appointment | general.js:53 |
| GET | /api/appointments/requests | appointments:write | Booking requests from the patient app | general.js:55 |
| GET | /api/appointments/:id | appointments:read | One appointment | general.js:56 |
| POST | /api/patients/:id/intake/desk | appointments:write | Reception marks the intake complete | general.js:57 |
| PATCH | /api/appointments/:id | appointments:write | Change status / time (confirm, check in, arrive...) | general.js:58 |
| GET | /api/queue | appointments:read | Today's live queue | general.js:59 |
| GET | /api/doctors | appointments:read | Doctors list for booking | general.js:73 |
| GET | /api/urgent-requests | urgent:read | Urgent requests from the app | general.js:112 |
| POST | /api/urgent-requests/:id/handle | urgent:write | Reception handles an urgent request | general.js:113 |
| GET | /api/reminders | reminders:write | Tomorrow's patients to remind | general.js:114 |
| POST | /api/appointments/:id/reminded | reminders:write | Mark as reminded | general.js:115 |
| POST | /api/appointments/:id/insurance | billing:write | Insurance approval number / status | general.js:116 |

### Stock
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/stock | stock:read | Stock list | general.js:62 |
| GET | /api/stock/alerts | stock:read | Low / expiring items | general.js:63 |
| GET | /api/stock/choices | stock:read | Categories, units, places | general.js:64 |
| POST | /api/stock | stock:write | Add an item (assistant) | general.js:65 |
| PATCH | /api/stock/:id | stock:write | Edit an item | general.js:66 |
| POST | /api/stock/purchase-orders | stock:order | Admin creates a purchase order | general.js:68 |
| GET | /api/stock/purchase-orders | stock:read | Purchase orders list | general.js:69 |
| PATCH | /api/stock/:id/price | stock:price | Admin sets the unit price | general.js:70 |
| GET | /api/stock/:id/movements | stock:read | In / out history of an item | general.js:71 |
| POST | /api/stock/:id/movements | stock:write | Record use or restock | general.js:72 |

### Dashboard, billing, notifications, settings
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/dashboard/doctor | visits:read | Doctor dashboard numbers | general.js:76 |
| GET | /api/billing/ready | billing:write | Visits ready to bill | general.js:79 |
| POST | /api/billing/invoices | billing:write | Create an invoice (needs insurance approval or self-pay) | general.js:80 |
| GET | /api/notifications | notifications:read | Notifications | general.js:83 |
| POST | /api/notifications/read | notifications:read | Mark as read | general.js:84 |
| GET | /api/alerts/state | notifications:read | Alerts already seen / acknowledged (all devices) | general.js:108 |
| POST | /api/alerts/state | notifications:read | Save seen / acknowledged alerts | general.js:109 |
| GET | /api/settings/clinic | options:read | Clinic hours and supplier | general.js:103 |
| PUT | /api/settings/hours | settings:write | Admin changes clinic hours | general.js:104 |
| PUT | /api/settings/supplier | settings:write | Admin changes the supplier | general.js:105 |

### Partner pharmacist
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/pharmacy/inbox | rx:verify | Prescriptions sent to this pharmacy | general.js:119 |
| GET | /api/pharmacy/rx/:token | rx:verify | Open a prescription by QR link | general.js:120 |
| POST | /api/pharmacy/rx/:token/dispense | rx:dispense | Mark as dispensed | general.js:121 |

### Patients and history
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/patients | patients:read | Search patients (archived only for reception) | clinical.js:29 |
| POST | /api/patients | patients:write | Register a patient (reception) | clinical.js:34 |
| GET | /api/patients/:id | patients:read | One patient | clinical.js:35 |
| PATCH | /api/patients/:id | patients:write | Edit patient details (reception) | clinical.js:36 |
| POST | /api/patients/:id/restore | patients:archive | Restore an archived patient | clinical.js:37 |
| POST | /api/patients/:id/vitals-request | vitals:request | Doctor asks the assistant for vitals | clinical.js:39 |
| POST | /api/patients/:id/archive | patients:archive | Archive a patient | clinical.js:46 |
| GET | /api/patients/:id/record | history:read | Full record (opening it is audited) | clinical.js:49 |
| GET | /api/patients/:id/history | history:read | Medical history sheet | clinical.js:69 |
| PUT | /api/patients/:id/history | history:write | Save medical history | clinical.js:70 |
| POST | /api/patients/:id/allergies | history:write | Add an allergy | clinical.js:71 |
| DELETE | /api/patients/:id/allergies/:allergyId | history:write | Remove an allergy | clinical.js:72 |
| POST | /api/patients/:id/medications | history:write | Add a current medicine | clinical.js:73 |
| PATCH | /api/patients/:id/medications/:medicationId | history:write | Change / stop a medicine | clinical.js:74 |
| POST | /api/intakes/:id/confirm | history:write | Doctor confirms the patient's intake answers | clinical.js:75 |
| GET | /api/intakes/pending | intake:read | Intakes waiting for confirmation | clinical.js:163 |

### Visits and consultation
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/visits | visits:read | Visits list | clinical.js:78 |
| POST | /api/visits | visits:write | Start a visit | clinical.js:79 |
| GET | /api/visits/:id | visits:read | One visit | clinical.js:80 |
| PATCH | /api/visits/:id | visits:write | Save the consultation sheet (vitals: assistant only) | clinical.js:92 |
| POST | /api/visits/:id/complete | visits:write | Finish the visit | clinical.js:93 |
| GET | /api/visits/:id/plans | visits:read | Treatment plan | clinical.js:94 |
| PUT | /api/visits/:id/plans | visits:write | Save the treatment plan (one line) | clinical.js:95 |
| POST | /api/visits/:id/suggestions/live | ai:use | Live decision support while typing | clinical.js:98 |
| POST | /api/visits/:id/suggestions | ai:use | Decision support (AI + rules) | clinical.js:99 |
| POST | /api/suggestions/:id/decision | ai:use | Doctor accepts / rejects a suggestion | clinical.js:100 |
| GET | /api/summaries | visits:read | Visit summaries | clinical.js:103 |
| POST | /api/summaries | ai:use | Make a summary (AI) | clinical.js:104 |
| PATCH | /api/summaries/:id | summaries:approve | Edit a summary | clinical.js:105 |
| POST | /api/summaries/:id/approve | summaries:approve | Approve (then the patient can see it) | clinical.js:106 |
| POST | /api/transcriptions | transcription:run | Save the speech transcript as a draft | clinical.js:110 |
| PATCH | /api/transcriptions/:id | transcription:run | Edit the transcript | clinical.js:111 |

### Prescriptions, documents, audiograms
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/prescriptions | prescriptions:read | Prescriptions list | clinical.js:114 |
| POST | /api/prescriptions/check | prescriptions:write | Safety check (allergies, child dose, interactions) | clinical.js:115 |
| POST | /api/prescriptions | prescriptions:write | Write a prescription | clinical.js:118 |
| GET | /api/prescriptions/:id | prescriptions:read | One prescription | clinical.js:119 |
| PUT | /api/prescriptions/:id | prescriptions:write | Change a prescription | clinical.js:120 |
| GET | /api/prescriptions/:id/fhir | prescriptions:read | FHIR R4 export | clinical.js:167 |
| GET | /api/documents | documents:read | Documents list | clinical.js:123 |
| POST | /api/documents | documents:write | Upload a scan / photo | clinical.js:124 |
| GET | /api/documents/:id | documents:read | One document | clinical.js:125 |
| GET | /api/documents/:id/file | documents:read | Open the file | clinical.js:126 |
| POST | /api/documents/:id/process | ocr:run | Read it (OCR printed / OSR handwriting) | clinical.js:133 |
| POST | /api/documents/:id/review | ocr:run | Doctor checks the read text | clinical.js:134 |
| DELETE | /api/documents/:id | documents:delete | Delete a document | clinical.js:135 |
| GET | /api/patients/:id/audiograms | audiograms:read | Hearing tests | clinical.js:141 |
| POST | /api/audiograms | audiograms:write | Record a hearing test (assistant) | clinical.js:142 |

### Follow-up, referrals, surgery
| Method | Address | Permission | Why | Where |
|---|---|---|---|---|
| GET | /api/followups | followups:read | Follow-up programs and alerts | clinical.js:145 |
| POST | /api/followups | followups:create | New program (assistant only) | clinical.js:146 |
| POST | /api/followups/:id/acknowledge | followups:write | Doctor acknowledges an alert | clinical.js:147 |
| GET | /api/followups/:id/checkins | followups:read | Daily check-ins of a program | clinical.js:148 |
| GET | /api/referrals | referrals:read | Referrals list | clinical.js:153 |
| POST | /api/referrals | referrals:write | New referral | clinical.js:154 |
| PATCH | /api/referrals/:id | referrals:write | Update a referral (only the doctor edits the letter) | clinical.js:155 |
| GET | /api/surgery-preps | surgery:read | "Before your surgery" plans | clinical.js:158 |
| POST | /api/surgery-preps | surgery:write | New surgery prep plan | clinical.js:159 |
| PATCH | /api/surgery-preps/:id | surgery:write | Change a plan | clinical.js:160 |

---

## 3. References

### 3a. Clinical guidelines and papers (16)
Kept in `backend/src/reference/clinicalReferences.js`; links open through doi.org. Shown in the app on the "Before surgery" page and next to treatment templates and decision support.

| # | ID | Reference | Year | DOI / link | Used in |
|---|---|---|---|---|---|
| 1 | aao-ome-2016 | Rosenfeld RM et al. Clinical Practice Guideline: Otitis Media with Effusion (Update). Otolaryngol Head Neck Surg 154(1 Suppl):S1-S41 | 2016 | 10.1177/0194599815623467 (PMID 26832942) | treatmentTemplates.js, surgeryPrep.js |
| 2 | aap-aom-2013 | Lieberthal AS et al. The Diagnosis and Management of Acute Otitis Media. Pediatrics 131(3):e964-e999 | 2013 | 10.1542/peds.2012-3488 (PMID 23439909) | treatmentTemplates.js |
| 3 | aao-aoe-2014 | Rosenfeld RM et al. Clinical Practice Guideline: Acute Otitis Externa. Otolaryngol Head Neck Surg 150(1 Suppl):S1-S24 | 2014 | 10.1177/0194599813517083 (PMID 24491310) | treatmentTemplates.js |
| 4 | aao-ssnhl-2019 | Chandrasekhar SS et al. Clinical Practice Guideline: Sudden Hearing Loss (Update). Otolaryngol Head Neck Surg 161(1_suppl):S1-S45 | 2019 | 10.1177/0194599819859885 (PMID 31369359) | treatmentTemplates.js, decisionSupportService.js |
| 5 | aao-bppv-2017 | Bhattacharyya N et al. Clinical Practice Guideline: Benign Paroxysmal Positional Vertigo (Update). Otolaryngol Head Neck Surg 156(3_suppl):S1-S47 | 2017 | 10.1177/0194599816689667 (PMID 28248609) | treatmentTemplates.js |
| 6 | aao-sinusitis-2025 | AAO-HNSF Guideline Update Group. Clinical Practice Guideline: Adult Sinusitis Update. Otolaryngol Head Neck Surg 173(S1):S1-S56 | 2025 | 10.1002/ohn.1344 (PMID 40742114) | treatmentTemplates.js |
| 7 | aao-ar-2015 | Seidman MD et al. Clinical Practice Guideline: Allergic Rhinitis. Otolaryngol Head Neck Surg 152(1 Suppl):S1-S43 | 2015 | 10.1177/0194599814561600 (PMID 25644617) | treatmentTemplates.js |
| 8 | aao-tonsillectomy-2019 | Mitchell RB et al. Clinical Practice Guideline: Tonsillectomy in Children (Update). Otolaryngol Head Neck Surg 160(1_suppl):S1-S42 | 2019 | 10.1177/0194599818801757 (PMID 30798778) | surgeryPrep.js |
| 9 | aao-dysphonia-2018 | Stachler RJ et al. Clinical Practice Guideline: Hoarseness (Dysphonia) (Update). Otolaryngol Head Neck Surg 158(1_suppl):S1-S42 | 2018 | 10.1177/0194599817751030 (PMID 29494321) | decisionSupportService.js |
| 10 | aao-cerumen-2017 | Schwartz SR et al. Clinical Practice Guideline (Update): Earwax (Cerumen Impaction). Otolaryngol Head Neck Surg 156(1_suppl):S1-S29 | 2017 | 10.1177/0194599816671491 (PMID 28045591) | treatmentTemplates.js |
| 11 | aao-epistaxis-2020 | Tunkel DE et al. Clinical Practice Guideline: Nosebleed (Epistaxis). Otolaryngol Head Neck Surg 162(1_suppl):S1-S38 | 2020 | 10.1177/0194599819890327 (PMID 31910111) | treatmentTemplates.js, surgeryPrep.js |
| 12 | asa-fasting-2023 | Joshi GP et al. 2023 ASA Practice Guidelines for Preoperative Fasting (modular update). Anesthesiology 138(2):132-151 | 2023 | 10.1097/ALN.0000000000004381 (PMID 36629465) | surgeryPrep.js (fasting times) |
| 13 | mallampati-1985 | Mallampati SR et al. A clinical sign to predict difficult tracheal intubation. Can Anaesth Soc J 32(4):429-434 | 1985 | 10.1007/BF03011357 (PMID 4027773) | Mallampati field on the history sheet (sheetSchema.js) |
| 14 | who-hearing-2021 | World Health Organization. World report on hearing. Geneva: WHO | 2021 | who.int/publications/i/item/9789240020481 | Hearing-loss grades (options.js, sheet) |
| 15 | brodsky-1989 | Brodsky L. Modern assessment of tonsils and adenoids. Pediatr Clin North Am 36(6):1551-1569 | 1989 | 10.1016/s0031-3955(16)36806-7 (PMID 2685730) | Tonsil size grade on the sheet |
| 16 | house-brackmann-1985 | House JW, Brackmann DE. Facial nerve grading system. Otolaryngol Head Neck Surg 93(2):146-147 | 1985 | 10.1177/019459988509300202 (PMID 3921901) | Facial palsy grades (options.js), decisionSupportService.js |

### 3b. ENT news page sources (doctor > ENT news)
In `frontend/src/pages/doctor/EntNews.jsx`. All official organisation sites (.org, .int, .gov, .md).

| Item | Date | Source |
|---|---|---|
| AAO-HNSF Clinical Practice Guideline: Tinnitus (Update) | 2026-10-12 | entnet.org/quality-practice/quality-products/clinical-practice-guidelines/cpg-tinnitus-update/ |
| AAO-HNSF Clinical Practice Guideline: Adult Sinusitis (Update) | 2025-07-31 | bulletin.entnet.org/article/new-cpg-adult-sinusitis-update/ |
| AAO-HNSF guidelines in development | in development | entnet.org/quality-practice/quality-products/clinical-practice-guidelines/ |
| World Hearing Day 2026: hearing care for all children | 2026-03-03 | who.int/news/item/03-03-2026-who-highlights-the-importance-of-addressing-childhood-hearing-loss |
| NIDCD asks for ideas for its 2028–2032 strategic plan | 2026-10-23 | grants.nih.gov/grants/guide/notice-files/NOT-DC-26-008.html |
| NIDCD invests in large-scale hearing and balance data (EarBase) | 2026-02-01 | nidcd.nih.gov (director's message) |
| HEARS Maryland trial: community hearing care for older adults | 2026-07-01 | clinicaltrials.gov/study/NCT07699146 |
| IFOS 2026: 23rd World Congress of ORL-HNS | 9–13 Sep 2026 | ifosistanbul2026.org/en/meeting-information |
| ERS Rhino Refresher 2026 (virtual) | 3 Oct 2026 | europeanrhinologicsociety.org/event/ers-rhino-refresher-2026/ |
| AAO-HNSF 2026 Annual Meeting & OTO EXPO | 17–20 Oct 2026 | entnet.org/events/annual-meeting/ |
| WHO World Hearing Forum meeting | 17–18 Nov 2026 | who.int (events) |
| World Hearing Day 2027 | 3 Mar 2027 | who.int/campaigns/world-hearing-day |
| COSM 2027 | 7–11 Apr 2027 | cosm.md |
| ERS-ISIAN-IRS 2027, Seville | 20–23 Jun 2027 | ceorlhns.org (members news) |
| AAO-HNSF 2027 Annual Meeting & OTO EXPO | 18–21 Sep 2027 | entnet.org/education/annual-meeting-webcasts/ |

### 3c. Technical references (not clinical)
| Reference | Where |
|---|---|
| HL7 FHIR R4 code systems (hl7.org/fhir/sid/icd-10, terminology.hl7.org) | frontend/src/components/schedule/fhirBundle.js |
| ICD-10 codes for diagnoses | backend/src/reference/options.js, sheetSchema.js |
| openFDA endpoint documentation (open.fda.gov) | backend/src/services/drugService.js (comment) |
| DrugBank Clinical API documentation (go.drugbank.com) | backend/src/services/drugService.js (comment); the only `.com` address, because it is the API's own site |
