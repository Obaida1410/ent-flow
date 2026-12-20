# SRS - 5. User interface and data model
Owner: Member 5 (A-Ram-adan)

| ID | Requirement | Priority |
|---|---|---|
| FR-U1 | Each role sees only its own menu (`menus.js`), including the new pharmacist role | High |
| FR-U2 | The alert bell keeps seen / dismissed alerts per user across reloads and devices | Medium |
| FR-U3 | New pages are found automatically (`import.meta.glob`), so a missing part never breaks the build | High |
| FR-U4 | Forms validate before sending; the payer select lists cash and insurance companies | Medium |
| FR-U5 | Admin screens: users and roles, audit log, clinic settings | High |

## Data model
See `er-diagram.drawio`: main tables `users`, `patients`, `appointments`, `visits`, `prescriptions`,
`prescription_items`, `followups`, `checkins`, `stock_items`, `stock_movements`, `purchase_orders`,
`alert_states`, `clinic_settings`, `audit_log` (SQLite, migrations 001-004).

Acceptance: `alerts.test.js` + the frontend build in CI. Diagrams: `er-diagram.drawio`, `state-appointment-and-alerts.drawio`.

Screens: see the running app at https://ent-flow-clinic.vercel.app - the alert bell, the role menus and the payer select are all visible there.
