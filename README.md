# ENT Flow

![CI](https://github.com/Obaida1410/ent-flow/actions/workflows/ci.yml/badge.svg)
![Deploy](https://github.com/Obaida1410/ent-flow/actions/workflows/deploy.yml/badge.svg)

**Live demo:** https://ent-flow-clinic.vercel.app (frontend on Vercel, API on Railway). Demo logins are given to the examiners privately.



A clinic management system for an ear, nose and throat (ENT) clinic.

- **Frontend:** React 18 + Vite (`frontend/`), the clinic's original ENT Flow design connected to the backend
- **Backend:** Node.js 22 + Express (`backend/`)
- **Database:** SQLite through Node's built-in `node:sqlite` (`backend/data/ent-flow.db`), with migrations
- **Documentation:** `docs/ENT-Flow-Technical-Documentation.pdf` (architecture, API, UML, ERD, tests, references)

## What's new (v2.7)

- Pharmacy orders: a prescription sent to a pharmacy gets a status (Received, Preparing, Ready or Out for delivery, Dispensed, Cannot fill, Cancelled), with prices, substitutes and a timeline
- Pharmacy profile (address, hours, delivery) and photos of medicine boxes
- Lab results with a date and a fixed unit for each test
- Queue status by QR code, live page updates, and medical history at sign-up
- Doctor's consent before the AI suggestions, ICD-11 diagnosis codes, ENT news by topic (PubMed)

## What's new (v2.6)

- Roles tightened: reception registers patients and books; doctors read. New **pharmacist** role
- Stock with prices, movements and purchase orders; insurance approvals; appointment reminders
- Pharmacy link: QR code on each prescription, FHIR export, pharmacist inbox and dispensing
- Patient app: online booking, cancel, profile; follow-up alert fixes
- Persistent alerts (state saved per user), clinic hours and supplier settings
- Continuous deployment: `.github/workflows/deploy.yml` deploys main to Railway + Vercel (see `DEPLOY.md`)

## What's new (v2.1)

| Change | Why / reference |
|---|---|
| Clinical alerts never pop up; they collect under the **Alerts** button in the top bar and show only when pressed | Lecture 6 (CDSS function): avoid generating excessive alerts |
| Consultation tabs follow **SOAP**: S (Medical sheet, Conversation), O (Examination), A (Decision support), P (Treatment plan), then Summary | Lecture 4: SOAP documentation process |
| Treatment plan is a **1 → 2 → 3 stepper** (one line at a time) with a one-click **guideline order** | Lecture 4: pre-constructed order confirmed with a single click |
| Audiogram redrawn: -10 to 120 dB HL, **WHO 2021 grade bands**, ASHA symbols, live preview while entering | WHO World report on hearing (2021); same grades as `hearing.js` |
| Sound simulator: 6 synthesised sounds (tones, warble, speech vowels, birdsong, doorbell, noise), **live spectrum + waveform graph** with the patient's thresholds, audiogram playhead | Web Audio API, band-wise attenuation model |
| **Kids mode** for child profiles: original cartoon characters, face pain scale, medicine stars, confetti (parent can switch off) | WHO World Hearing Day 2026: hearing care for all children |
| Help chatbot answers **instantly** from help articles; AI only when needed (faster model first, 8 s timeout, no retries, cached) | — |
| Autocomplete: list loaded once and filtered locally (instant), typo-tolerant, ENT abbreviations (OME, BPPV, SSNHL…), highlighted matches, **Tab** accepts; inline phrase suggestions in long texts | — |
| Doctor page **ENT news & events**: conferences (upcoming/past) and guideline/research news, every item linked to its official .org/.gov/.int source | Lecture 4: access to knowledge resources |
| Modern look (`frontend/src/styles-modern.css`): Plus Jakarta Sans, softer cards, tinted alerts, smooth transitions | — |

Consistency fixes: audiogram shading used the old 26–40 dB "mild" band while grades used WHO 2021 (now one scale everywhere); duplicate grade function in Hearing tools replaced by `hearing.js`; audiogram range check (-10 to 120 dB HL) added on entry. Note: the rhinosinusitis template still cites the 2015 AAO-HNS guideline; a 2025 update exists (flagged on the news page).

## 1. Requirements

- Node.js **22.13 or newer** (needed for the built-in SQLite module)
- Chrome or Edge for voice dictation and recording

## 2. Install and run

```bash
npm run install:all                       # backend + frontend packages
cp backend/.env.example backend/.env      # then edit the values you need
npm run seed                              # optional demo data (deletes existing data!)
npm run dev                               # backend :4000 + frontend http://localhost:5173
```

- With `npm run seed`, the demo accounts and their random passwords are written to
  `backend/data/demo-credentials.txt` (local development only).
- Without seeding, the first start creates one administrator: the password is `ADMIN_PASSWORD`
  from `.env`, or a random one written to `backend/data/initial-admin.txt`. Sign in, change it,
  and create the staff accounts under **User management**.

### Production

```bash
npm run build                                     # builds frontend/dist
NODE_ENV=production JWT_SECRET=<long random> npm start   # API + built frontend on :4000
```

Serve it behind HTTPS (the refresh cookie is `Secure` in production).

## 3. Optional external services (`backend/.env`)

| Feature | Variable(s) | Without it |
|---|---|---|
| AI summaries, diagnosis suggestions, handwriting (OSR), help chatbot (Gemma 4 via the Gemini API) | `GEMINI_API_KEY`, `AI_MODEL` (`gemma-4-31b-it`), `AI_FALLBACK_MODEL` (`gemma-4-26b-a4b-it`) | Template summaries, rule-based checks, keyword help (labelled in the UI) |
| openFDA drug search | `OPENFDA_API_KEY` (optional) | Works without a key (lower daily limit) |
| DrugBank drug search | `DRUGBANK_API_KEY` | Catalog + openFDA only |
| OCR (printed text) | none (Tesseract.js runs locally; language data downloads once) | — |
| Speech-to-text (consultation recording and dictation) | none: runs in the browser (Web Speech API, Chrome or Edge, microphone permission) | Type the note |

Gemma 4 on the shared Gemini API can take 20 s to 2 min per request and sometimes answers "high demand";
the backend retries and switches to the fallback model before showing a "busy" message.

## 4. Tests

```bash
npm test     # backend: one test file per part (core, frontdesk, clinical, patientcare) + auth, audit, rate limiting
```

The same tests and the frontend build run automatically in GitHub Actions on every push and pull request (`.github/workflows/ci.yml`).

## 5. Roles

| Role | Main pages |
|---|---|
| Doctor | Dashboard, Schedule, Patients, Patient record, Visit details, Consultation (medical sheet, examination, conversation & note, decision support, treatment plan, summary), Prescriptions, Follow-up, Hearing tools, Before surgery, Referrals, Document scan |
| Nurse / Audiologist | Today, Patients, Patient record, Hearing tools, Before surgery, Document scan |
| Receptionist | Live queue, Schedule, Patients, Referrals, Document scan |
| Patient / Parent | My health, Daily check-in, Before your visit, Before your surgery (English / Arabic) |
| Clinic Administrator | Overview, User management, Audit logs |

Permissions are enforced by the backend (`backend/src/auth/permissions.js`); the menus only decide what is shown.

## 6. Team structure (5 parts)

The code is split into five parts that are merged one by one through pull requests. Each part is self-contained:
backend feature modules in `backend/src/routes/modules/` and their demo data in `backend/src/db/seeds/` are loaded automatically,
and frontend pages are found automatically by `App.jsx` (`import.meta.glob`), so the app builds and the tests pass after every merge.

| Part | Owner | Main content |
|---|---|---|
| 1. Backend platform, security, CI | Member 1 | server, database, sign-in and roles, audit log, user and patient core API, GitHub Actions |
| 5. Frontend shell, UI, admin screens | Member 5 | app shell, login, sidebar and top bar, shared components (fields, autocomplete, alerts), styles, user management and audit log screens |
| 2. Front desk, nurse, hearing | Member 2 | live queue, schedule, patients, nurse workspace, document scan (OCR), hearing tools, referrals, surgery checklists |
| 3. Consultation and decision support | Member 3 | SOAP consultation, live decision support, treatment plan, summaries, prescriptions with safety checks |
| 4. Patient care | Member 4 | patient / kids app, follow-up alerts, dashboards, patient record, help chatbot, ENT news |

See `CONTRIBUTING.md` for branches, pull requests and the project board.

## 7. Folder guide

```
backend/src/
  server.js, app.js, config.js
  auth/permissions.js          roles and permissions
  middleware/                  authenticate, requirePermission, requestId
  routes/                      auth, admin + modules/ (10-core, 20-frontdesk, 30-clinical, 40-patient-care, 41-me)
  services/                    business rules (one file per area) + auditService, aiService, ocrService ...
  reference/sheetSchema.js     the paper ENT sheet as structured fields
  reference/options.js         starting lists for every dropdown
  db/                          database.js, migrate.js, migrations/, seed.js, seeds/ (demo data per part)
backend/tests/                 node:test suites
frontend/src/
  services/api.js              the only file that calls the backend
  components/fields.jsx        Combo / MultiCombo / LongText (dropdown + autocomplete + dictation)
  components/SheetForm.jsx     draws the medical sheet
  pages/                       doctor/, nurse/, reception/, admin/, patient/, Login.jsx
docs/
  ENT-Flow-Technical-Documentation.pdf
  diagrams/                    UML / ERD sources
  tools/                       extract.js, screenshots.py, build_docs.py (regenerate the PDF)
```

## 8. Regenerating the documentation

```bash
node docs/tools/extract.js > docs/build/extract.json
(cd backend && npm test -- --test-reporter=spec > ../docs/build/test-results.txt)
python docs/tools/screenshots.py . docs/build/screens     # app must be running on :4000 with demo data
python docs/tools/build_docs.py
```
(`docs/tools` needs `npm install` once for Mermaid; Python needs `playwright` and `pypdf`, and Microsoft Edge.)

Frontend details (how to run it, folder structure, how pages are found): see [frontend/README.md](frontend/README.md).
