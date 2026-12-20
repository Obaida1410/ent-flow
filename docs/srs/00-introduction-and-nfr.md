# SRS - 1. Introduction, users and non-functional requirements
Owner: Member 1 (Obaida1410)

## 1.1 Purpose
ENT Flow is a web system for one ear, nose and throat clinic: front desk, nurse, doctor, patient app,
partner pharmacy and administration in one place.

## 1.2 Scope
In scope: patients, appointments, visits, prescriptions, follow-up after surgery, stock, billing,
audit log. Out of scope: insurance company integration, lab systems, video visits.

## 1.3 Users and roles
| Role | What they do |
|---|---|
| Receptionist | registers patients, books, checks in, insurance, invoices |
| Nurse | vitals, follow-up start, stock |
| Doctor | consultation, prescriptions, follow-up review (reads patient files, does not book) |
| Patient | own records, online booking, daily check-in, urgent message |
| Pharmacist | sees only prescriptions sent to them or opened by QR; dispenses |
| Admin | users and roles, clinic settings, prices, purchase orders, audit log |

## 1.4 Platform requirements (Member 1)
| ID | Requirement |
|---|---|
| FR-P1 | Sign in with username + password; JWT access token (15 min) and refresh cookie |
| FR-P2 | Every request is checked against the role's permissions (`auth/permissions.js`) |
| FR-P3 | Admin sets opening hours, slot length (10/15/20/30 min) and closed days; invalid values are refused |
| FR-P4 | Each user's alert states (seen / dismissed) are stored on the server |
| FR-P5 | Every sensitive action writes an append-only audit event |

## 1.5 Non-functional requirements
| ID | Requirement | How we meet it |
|---|---|---|
| NFR-1 Security | passwords bcrypt-hashed, login rate limit, account lock after 5 failures | `authService.js`, `rateLimit.test.js` |
| NFR-2 Privacy | patients only reach their own records; pharmacist cannot list patients | `patient_access`, tests |
| NFR-3 Availability | live 24/7 on Railway + Vercel, data on a persistent volume | `DEPLOY.md`, `deploy.yml` |
| NFR-4 Maintainability | feature modules load automatically; CI runs tests + build on every PR | `ci.yml` |
| NFR-5 Usability | Arabic + English help chatbot, mobile-friendly patient app | `chatService.js` |
| NFR-6 Performance | API answers < 300 ms for normal pages on the free tier | manual check |

## 1.6 Live system
Website: https://ent-flow-clinic.vercel.app - API on Railway. Demo logins are given privately.
