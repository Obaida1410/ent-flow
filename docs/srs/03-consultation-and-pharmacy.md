# SRS - 3. Consultation, prescriptions and pharmacy
Owner: Member 3 (malakcodes06)

| ID | Requirement | Priority |
|---|---|---|
| FR-C1 | Doctor fills the ENT exam sheet; right/left fields keep both sides; unknown fields are dropped | High |
| FR-C2 | Decision support gives allergy alerts and a guideline treatment template; the doctor accepts or rejects | High |
| FR-C3 | One treatment plan per visit | Medium |
| FR-C4 | Prescription check blocks allergies, duplicates, missing doses, codeine under 12, children without weight | High |
| FR-C5 | Every prescription has a random verify token shown as a QR code | High |
| FR-C6 | Anyone with the QR can see the prescription (public page, rate limited) and download FHIR JSON | Medium |
| FR-C7 | A pharmacist dispenses it once; a second dispense is refused (409); dispensing is audited | High |
| FR-C8 | Pharmacist cannot open patient files | High |

Acceptance: `clinical.test.js`, `pharmacy.test.js`. Diagrams: `class-diagram.drawio`, `sequence-prescription-pharmacy.drawio`.

## User stories

1. As a doctor, I want the system to warn me when a medicine clashes with the patient's allergy or age, so I don't prescribe something unsafe.
2. As a patient, I want my prescription to have a QR code, so anyone with the code can open a read-only, rate-limited copy without calling the clinic.
3. As a pharmacist, I want to open the QR link and mark the prescription as dispensed, so that the system refuses a second recorded dispense and double dispensing is much less likely.

Why FHIR: We use FHIR, the HL7 standard for health data, so a pharmacy system can read the prescription directly instead of retyping it.
