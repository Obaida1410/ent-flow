-- =========================================================
-- 005_doctor_review.sql  (v2.7, changes asked for by the clinic doctor)
-- 1. AI consent: a doctor agrees once (per consent version) before the
--    AI part of decision support is used.
-- 2. User preferences: e.g. which ENT news topics a doctor follows.
-- 3. Lab results: one row per test result, with its date, a fixed unit
--    per test (from the catalog) and who entered it.
-- =========================================================

CREATE TABLE IF NOT EXISTS ai_consents (
  user_id      TEXT NOT NULL REFERENCES users(id),
  version      TEXT NOT NULL,
  accepted_at  TEXT NOT NULL,
  PRIMARY KEY (user_id, version)
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id     TEXT NOT NULL REFERENCES users(id),
  key         TEXT NOT NULL,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE IF NOT EXISTS lab_results (
  id           TEXT PRIMARY KEY,
  patient_id   TEXT NOT NULL REFERENCES patients(id),
  visit_id     TEXT REFERENCES visits(id),
  test_code    TEXT NOT NULL,
  test_name    TEXT NOT NULL,
  value        REAL,
  value_text   TEXT,
  unit         TEXT NOT NULL,
  taken_at     TEXT NOT NULL,
  note         TEXT,
  entered_by   TEXT NOT NULL REFERENCES users(id),
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lab_results_patient ON lab_results(patient_id, taken_at);
