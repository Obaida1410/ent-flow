# SRS - 2. Front desk, nurse and stock
Owner: Member 2 (shahdraafat057-crypto)

| ID | Requirement | Priority |
|---|---|---|
| FR-F1 | Reception registers a patient (name required; phone, date of birth, payer optional) | High |
| FR-F2 | Reception books an appointment in a free slot; double booking the same doctor is refused | High |
| FR-F3 | Status flow Booked -> Checked in -> Waiting -> In visit -> Completed; Cancelled / No-show | High |
| FR-F4 | Insurance approval number can be recorded on an appointment | Medium |
| FR-F5 | Reminders list for tomorrow's appointments; marking one as reminded | Medium |
| FR-F6 | Nurse adds stock items and records movements (Restocked, Used, Expired / discarded, Count correction); quantity never below 0 and every movement is kept | High |
| FR-F7 | Items under their minimum or close to expiry appear as alerts | Medium |
| FR-F8 | Only the admin sets prices and sends a purchase order; it is audited and the nurse is notified | Medium |

Acceptance: `frontdesk.test.js`, `stock.test.js`. Diagrams: `activity-front-desk.drawio`, `sequence-booking-checkin.drawio`.

## User stories

- As a receptionist, I want to see only the free time slots when I book an appointment, so that I never double-book the doctor.
- As a nurse, I want to record every use and restock of a supply item, so that the stock count is always correct and nothing runs out unnoticed.
- As an administrator, I want to set prices and send a purchase order for low items, so that the clinic reorders on time and I can see the cost.administrator, I want to set prices and send a purchase order for low items, so that the clinic reorders on time and I can see the cost.