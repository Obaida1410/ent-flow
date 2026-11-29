# How we work on ENT Flow

## Branches
- `main` is protected: nobody pushes to it directly. Every change arrives through a pull request.
- Branch names: `<type>/<issue-number>-<short-name>`, for example `feature/12-live-queue`, `fix/31-patient-picker-enter`, `ci/3-github-actions`.

## Commits
- Small commits with a clear message in the present tense: `Add double-booking check to appointments`.
- Mention the issue: `Add audiogram range check (#18)`.
- Never commit `backend/.env`, databases, uploads or `node_modules` (see `.gitignore`).

## Pull requests
1. Push your branch and open a pull request to `main` using the template.
2. Write `Closes #<issue>` so the issue closes when the PR is merged.
3. Ask one teammate to review. The reviewer leaves at least one comment and approves.
4. GitHub Actions (CI) must be green: backend tests and frontend build.
5. Merge with **Squash and merge** or **Create a merge commit**, then delete the branch.

## Issues
- Every task, bug and improvement is an issue with an assignee, a label, a milestone and an estimate.
- Bugs use the *Bug report* template. Tasks use the *Feature / task* template.

## Project board columns
`Backlog` → `Todo` → `In progress` → `In review` → `Done`

## Where the code of each part lives
| Part | Backend | Frontend |
|---|---|---|
| 1. Backend platform, security, CI | `src/app.js`, `config.js`, `auth/`, `middleware/`, `db/`, `routes/auth.js`, `routes/admin.js`, `routes/modules/10-core.js` | (none) |
| 5. Frontend shell, UI, admin screens | (none) | shell (`App.jsx`, `Layout.jsx`, shared components, styles), `Login`, admin users and audit |
| 2. Front desk, nurse, hearing | `routes/modules/20-frontdesk.js` + appointment, clinic, document, OCR services | Live queue, Schedule, Patients, Nurse workspace, Document scan, Hearing tools, Referrals, Before surgery |
| 3. Consultation and decision support | `routes/modules/30-clinical.js` + visit, decision support, summary, prescription, drug services | Consultation (SOAP), Prescriptions, Visit details |
| 4. Patient care | `routes/modules/40-patient-care.js`, `41-me.js` + follow-up, chatbot, dashboard services | Patient / kids app, Dashboard, Follow-up, Patient record, ENT news, admin Overview, help chatbot |

Feature modules are loaded automatically (`backend/src/routes/modules/*.js`, `backend/src/db/seeds/*.js`, frontend pages through `import.meta.glob` in `App.jsx`), so each part can be merged without editing the others.
