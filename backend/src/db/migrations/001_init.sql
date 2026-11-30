-- =========================================================
-- 001_init.sql  First schema of the ENT Flow database (SQLite).
-- Ids are text so they read well in the UI and in audit logs
-- (for example P-000012, V-000034).
-- =========================================================

-- ---------- Accounts and sessions ----------
CREATE TABLE users (
  id                    TEXT PRIMARY KEY,
  username              TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email                 TEXT UNIQUE COLLATE NOCASE,
  phone                 TEXT UNIQUE,
  password_hash         TEXT NOT NULL,
  full_name             TEXT NOT NULL,
  title                 TEXT,
  role                  TEXT NOT NULL CHECK (role IN ('doctor', 'receptionist', 'nurse', 'patient', 'admin')),
  is_active             INTEGER NOT NULL DEFAULT 1,
  must_change_password  INTEGER NOT NULL DEFAULT 0,
  failed_attempts       INTEGER NOT NULL DEFAULT 0,
  locked_until          TEXT,
  last_login_at         TEXT,
  password_changed_at   TEXT,
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  created_by            TEXT
);

-- Refresh-token sessions. Only a SHA-256 hash of the token is stored.
CREATE TABLE sessions (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id),
  refresh_token_hash  TEXT NOT NULL UNIQUE,
  created_at          TEXT NOT NULL,
  expires_at          TEXT NOT NULL,
  last_used_at        TEXT,
  revoked_at          TEXT,
  user_agent          TEXT,
  ip_address          TEXT
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

-- ---------- Audit log (append-only) ----------
CREATE TABLE audit_log (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id        TEXT NOT NULL UNIQUE,
  occurred_at     TEXT NOT NULL,
  user_id         TEXT,
  username        TEXT,
  user_role       TEXT,
  action          TEXT NOT NULL,
  category        TEXT NOT NULL,
  entity_type     TEXT,
  entity_id       TEXT,
  result          TEXT NOT NULL CHECK (result IN ('Success', 'Failure')),
  description     TEXT,
  metadata        TEXT,
  request_id      TEXT,
  ip_address      TEXT
);
CREATE INDEX idx_audit_time ON audit_log(occurred_at);
CREATE INDEX idx_audit_user ON audit_log(username);
CREATE INDEX idx_audit_action ON audit_log(action);

-- The database itself refuses to change or delete audit rows.
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;

-- ---------- Patients ----------
CREATE TABLE patients (
  id                    TEXT PRIMARY KEY,
  file_no               TEXT NOT NULL UNIQUE,
  full_name             TEXT NOT NULL,
  sex                   TEXT CHECK (sex IN ('Male', 'Female')),
  date_of_birth         TEXT,
  phone                 TEXT,
  national_id           TEXT,
  residence             TEXT,
  marital_status        TEXT,
  occupation            TEXT,
  payer                 TEXT,
  language              TEXT,
  blood_group           TEXT,
  is_child              INTEGER NOT NULL DEFAULT 0,
  -- Parent / guardian attributes (used when is_child = 1)
  guardian_name         TEXT,
  guardian_relation     TEXT,
  guardian_phone        TEXT,
  guardian_national_id  TEXT,
  guardian_occupation   TEXT,
  guardian_education    TEXT,
  school_grade          TEXT,
  birth_history         TEXT,
  vaccination_status    TEXT,
  weight_kg             REAL,
  notes                 TEXT,
  consent_at            TEXT,
  archived_at           TEXT,
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  created_by            TEXT
);
CREATE INDEX idx_patients_name ON patients(full_name);
CREATE INDEX idx_patients_phone ON patients(phone);

-- Which patient accounts may see which patient records
-- (a parent account can be linked to several children).
CREATE TABLE patient_access (
  user_id     TEXT NOT NULL REFERENCES users(id),
  patient_id  TEXT NOT NULL REFERENCES patients(id),
  relation    TEXT NOT NULL DEFAULT 'Self',
  PRIMARY KEY (user_id, patient_id)
);

CREATE TABLE allergies (
  id          TEXT PRIMARY KEY,
  patient_id  TEXT NOT NULL REFERENCES patients(id),
  type        TEXT NOT NULL,
  substance   TEXT NOT NULL,
  reaction    TEXT,
  severity    TEXT,
  created_at  TEXT NOT NULL,
  created_by  TEXT
);

CREATE TABLE medications (
  id          TEXT PRIMARY KEY,
  patient_id  TEXT NOT NULL REFERENCES patients(id),
  name        TEXT NOT NULL,
  dose        TEXT,
  status      TEXT NOT NULL DEFAULT 'Continue',
  source      TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

-- The patient-level part of the paper sheet (personal data, past and
-- family history). Stored as JSON keyed by the field ids in sheetSchema.js.
CREATE TABLE medical_history (
  patient_id  TEXT PRIMARY KEY REFERENCES patients(id),
  data        TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  updated_by  TEXT
);

-- ---------- Appointments and visits ----------
CREATE TABLE appointments (
  id            TEXT PRIMARY KEY,
  patient_id    TEXT NOT NULL REFERENCES patients(id),
  doctor_id     TEXT REFERENCES users(id),
  starts_at     TEXT NOT NULL,
  duration_min  INTEGER NOT NULL DEFAULT 20,
  reason        TEXT,
  visit_type    TEXT,
  status        TEXT NOT NULL DEFAULT 'Booked',
  room          TEXT,
  flag          TEXT,
  notes         TEXT,
  checked_in_at TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  created_by    TEXT
);
CREATE INDEX idx_appointments_start ON appointments(starts_at);

CREATE TABLE visits (
  id              TEXT PRIMARY KEY,
  patient_id      TEXT NOT NULL REFERENCES patients(id),
  appointment_id  TEXT REFERENCES appointments(id),
  doctor_id       TEXT REFERENCES users(id),
  visit_date      TEXT NOT NULL,
  visit_number    INTEGER NOT NULL DEFAULT 1,
  status          TEXT NOT NULL DEFAULT 'In progress',
  complaint       TEXT,
  diagnosis       TEXT,
  note            TEXT,      -- JSON: structured note fields
  sheet           TEXT,      -- JSON: visit part of the paper sheet (examination ... 3rd visit)
  exam_findings   TEXT,      -- JSON: findings marked on the anatomy pictures
  vitals          TEXT,      -- JSON
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  completed_at    TEXT
);
CREATE INDEX idx_visits_patient ON visits(patient_id);

-- Treatment plan in lines: first line, second line (if the first fails), third line
CREATE TABLE treatment_plans (
  id          TEXT PRIMARY KEY,
  visit_id    TEXT NOT NULL REFERENCES visits(id),
  patient_id  TEXT NOT NULL REFERENCES patients(id),
  line        INTEGER NOT NULL CHECK (line IN (1, 2, 3)),
  approach    TEXT,
  plan        TEXT,
  medications TEXT,
  procedure   TEXT,
  switch_if   TEXT,
  review_in   TEXT,
  status      TEXT NOT NULL DEFAULT 'Planned',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (visit_id, line)
);

-- AI or template summaries. Draft until the doctor approves.
CREATE TABLE summaries (
  id           TEXT PRIMARY KEY,
  patient_id   TEXT NOT NULL REFERENCES patients(id),
  visit_id     TEXT REFERENCES visits(id),
  kind         TEXT NOT NULL CHECK (kind IN ('visit', 'history', 'brief')),
  content      TEXT NOT NULL,
  source       TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'Draft',
  created_by   TEXT,
  created_at   TEXT NOT NULL,
  approved_by  TEXT,
  approved_at  TEXT
);

CREATE TABLE ai_suggestions (
  id          TEXT PRIMARY KEY,
  visit_id    TEXT NOT NULL REFERENCES visits(id),
  kind        TEXT NOT NULL,
  title       TEXT NOT NULL,
  detail      TEXT,
  confidence  REAL,
  source      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'Pending',
  decided_by  TEXT,
  decided_at  TEXT,
  created_at  TEXT NOT NULL
);

CREATE TABLE transcripts (
  id          TEXT PRIMARY KEY,
  visit_id    TEXT REFERENCES visits(id),
  patient_id  TEXT REFERENCES patients(id),
  provider    TEXT NOT NULL,
  model       TEXT,
  language    TEXT,
  raw_text    TEXT NOT NULL,
  text        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'Draft',
  duration_s  REAL,
  created_by  TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

-- ---------- Prescriptions ----------
CREATE TABLE prescriptions (
  id          TEXT PRIMARY KEY,
  patient_id  TEXT NOT NULL REFERENCES patients(id),
  visit_id    TEXT REFERENCES visits(id),
  doctor_id   TEXT REFERENCES users(id),
  issued_at   TEXT NOT NULL,
  weight_kg   REAL,
  advice      TEXT,
  status      TEXT NOT NULL DEFAULT 'Active',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE prescription_items (
  id               TEXT PRIMARY KEY,
  prescription_id  TEXT NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  position         INTEGER NOT NULL,
  drug             TEXT NOT NULL,
  dose             TEXT,
  route            TEXT,
  frequency        TEXT,
  duration         TEXT,
  instructions     TEXT
);

-- ---------- Documents, OCR / OSR ----------
CREATE TABLE documents (
  id              TEXT PRIMARY KEY,
  patient_id      TEXT REFERENCES patients(id),
  visit_id        TEXT REFERENCES visits(id),
  doc_type        TEXT NOT NULL,
  label           TEXT,
  original_name   TEXT NOT NULL,
  stored_name     TEXT NOT NULL,
  mime_type       TEXT NOT NULL,
  size_bytes      INTEGER NOT NULL,
  ocr_mode        TEXT,
  ocr_engine      TEXT,
  ocr_text        TEXT,
  ocr_confidence  REAL,
  extracted       TEXT,
  review_status   TEXT NOT NULL DEFAULT 'Not processed',
  uploaded_by     TEXT,
  created_at      TEXT NOT NULL,
  deleted_at      TEXT
);

-- ---------- Hearing ----------
CREATE TABLE audiograms (
  id          TEXT PRIMARY KEY,
  patient_id  TEXT NOT NULL REFERENCES patients(id),
  visit_id    TEXT REFERENCES visits(id),
  test_date   TEXT NOT NULL,
  frequencies TEXT NOT NULL,
  right_db    TEXT NOT NULL,
  left_db     TEXT NOT NULL,
  tympanometry_right TEXT,
  tympanometry_left  TEXT,
  entered_by  TEXT,
  created_at  TEXT NOT NULL
);

-- ---------- Follow-up and patient check-ins ----------
CREATE TABLE followups (
  id          TEXT PRIMARY KEY,
  patient_id  TEXT NOT NULL REFERENCES patients(id),
  program     TEXT NOT NULL,
  start_date  TEXT NOT NULL,
  days_total  INTEGER NOT NULL,
  level       TEXT NOT NULL DEFAULT 'Green',
  reason      TEXT,
  status      TEXT NOT NULL DEFAULT 'Active',
  acknowledged_by TEXT,
  acknowledged_at TEXT,
  created_by  TEXT,
  created_at  TEXT NOT NULL
);

CREATE TABLE checkins (
  id           TEXT PRIMARY KEY,
  followup_id  TEXT NOT NULL REFERENCES followups(id),
  patient_id   TEXT NOT NULL REFERENCES patients(id),
  pain         INTEGER,
  bleeding     TEXT,
  fluids       TEXT,
  temperature  REAL,
  note         TEXT,
  level        TEXT NOT NULL,
  reasons      TEXT,
  submitted_by TEXT,
  created_at   TEXT NOT NULL
);

CREATE TABLE intakes (
  id          TEXT PRIMARY KEY,
  patient_id  TEXT NOT NULL REFERENCES patients(id),
  answers     TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'Submitted',
  submitted_by TEXT,
  created_at  TEXT NOT NULL,
  confirmed_by TEXT,
  confirmed_at TEXT
);

-- ---------- Referrals ----------
CREATE TABLE referrals (
  id           TEXT PRIMARY KEY,
  patient_id   TEXT NOT NULL REFERENCES patients(id),
  direction    TEXT NOT NULL CHECK (direction IN ('Incoming', 'Outgoing')),
  counterpart  TEXT NOT NULL,
  reason       TEXT,
  letter       TEXT,
  status       TEXT NOT NULL DEFAULT 'Draft',
  created_by   TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

-- ---------- Before your surgery ----------
CREATE TABLE surgery_preps (
  id            TEXT PRIMARY KEY,
  patient_id    TEXT NOT NULL REFERENCES patients(id),
  procedure     TEXT NOT NULL,
  surgery_date  TEXT,
  arrival_time  TEXT,
  checklist     TEXT NOT NULL,
  notes         TEXT,
  status        TEXT NOT NULL DEFAULT 'Scheduled',
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

-- ---------- Notifications ----------
CREATE TABLE notifications (
  id          TEXT PRIMARY KEY,
  user_id     TEXT REFERENCES users(id),
  role        TEXT,
  title       TEXT NOT NULL,
  body        TEXT,
  level       TEXT NOT NULL DEFAULT 'info',
  link_page   TEXT,
  entity_id   TEXT,
  created_at  TEXT NOT NULL
);
CREATE TABLE notification_reads (
  notification_id TEXT NOT NULL REFERENCES notifications(id),
  user_id         TEXT NOT NULL REFERENCES users(id),
  read_at         TEXT NOT NULL,
  PRIMARY KEY (notification_id, user_id)
);

-- ---------- Billing and stock (owner overview) ----------
CREATE TABLE invoices (
  id              TEXT PRIMARY KEY,
  patient_id      TEXT NOT NULL REFERENCES patients(id),
  appointment_id  TEXT REFERENCES appointments(id),
  items           TEXT NOT NULL,
  amount          REAL NOT NULL,
  status          TEXT NOT NULL DEFAULT 'Unpaid',
  created_by      TEXT,
  created_at      TEXT NOT NULL,
  paid_at         TEXT
);

CREATE TABLE stock_items (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  quantity    INTEGER NOT NULL,
  minimum     INTEGER NOT NULL,
  expires_at  TEXT,
  updated_at  TEXT NOT NULL
);

-- ---------- Autocomplete memory ----------
-- Every value typed into a dropdown field is remembered here, so the
-- most used values come first next time.
CREATE TABLE option_values (
  field     TEXT NOT NULL,
  value     TEXT NOT NULL,
  uses      INTEGER NOT NULL DEFAULT 1,
  last_used TEXT NOT NULL,
  PRIMARY KEY (field, value)
);

-- Counters used to build readable ids (P-000001 ...)
CREATE TABLE id_counters (
  prefix  TEXT PRIMARY KEY,
  value   INTEGER NOT NULL
);
