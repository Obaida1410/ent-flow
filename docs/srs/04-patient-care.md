# SRS - 4. Patient care and patient app
Owner: Member 4 (Nadia605)

| ID | Requirement | Priority |
|---|---|---|
| FR-PC1 | A patient registers themself (consent required) and only reaches their own records | High |
| FR-PC2 | The patient sees free times and asks for an appointment; it waits as *Requested* until reception confirms | High |
| FR-PC3 | Past times and closed days are refused; at most two open bookings from the app | Medium |
| FR-PC4 | The patient cancels their own Booked / Requested appointment | Medium |
| FR-PC5 | Daily follow-up check-in after surgery; fresh blood, no fluids or 38.5 C turn the level red | High |
| FR-PC6 | Doctor dashboard shows counts and follow-up levels; admin overview shows clinic cards | Medium |
| FR-PC7 | Help chatbot answers from help articles in Arabic and English and refuses medical questions | Low |

Acceptance: `patientcare.test.js`, `booking.test.js`. Diagrams: `use-case-diagram.drawio`, `sequence-patient-booking.drawio`.
## User stories

| ID | User story | Acceptance |
|---|---|---|
| US-PC1 | As a patient, I want to book an appointment online, so I do not have to call the clinic | The booking waits as *Requested* until reception confirms |
| US-PC2 | As a patient, I want to cancel my own appointment, so the time is free for another patient | Only my Booked / Requested appointments can be cancelled |
| US-PC3 | As a doctor, I want a red alert when a check-in shows fresh blood, no fluids or high fever, so I can act fast after surgery | The follow-up turns Red and all doctors get a notification |
