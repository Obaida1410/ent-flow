-- no-foreign-keys
-- =========================================================
-- 004_v26_pharmacy.sql  (v2.6)
-- (The first line tells migrate.js to switch foreign keys off while the
--  users table is rebuilt; it checks them again afterwards.)
-- 1. New role: pharmacist (partner pharmacy account).
-- 2. Prescriptions: secure verify token for the QR code, sent-to
--    pharmacy, dispensed by / when.
-- 3. Appointments: insurance approval and reminder sent.
-- 4. Urgent requests from the patient app, handled by reception.
-- 5. Alert states (seen / dismissed) kept on the server per user.
-- 6. Clinic settings (opening hours, closed days, slot length, supplier).
-- 7. Purchase orders sent to the supplier from the stock alerts.
-- =========================================================

-- 1. users: the role list is a CHECK constraint, so the table is rebuilt
CREATE TABLE users_new (
  id                    TEXT PRIMARY KEY,
  username              TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email                 TEXT UNIQUE COLLATE NOCASE,
  phone                 TEXT UNIQUE,
  password_hash         TEXT NOT NULL,
  full_name             TEXT NOT NULL,
  title                 TEXT,
  role                  TEXT NOT NULL CHECK (role IN ('doctor', 'receptionist', 'nurse', 'patient', 'admin', 'pharmacist')),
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
INSERT INTO users_new SELECT id, username, email, phone, password_hash, full_name, title, role, is_active, must_change_password,
  failed_attempts, locked_until, last_login_at, password_changed_at, created_at, updated_at, created_by FROM users;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

-- 2. prescriptions
ALTER TABLE prescriptions ADD COLUMN verify_token TEXT;
ALTER TABLE prescriptions ADD COLUMN sent_to_user TEXT;
ALTER TABLE prescriptions ADD COLUMN sent_at TEXT;
ALTER TABLE prescriptions ADD COLUMN dispensed_at TEXT;
ALTER TABLE prescriptions ADD COLUMN dispensed_by TEXT;
ALTER TABLE prescriptions ADD COLUMN dispensed_pharmacy TEXT;
UPDATE prescriptions SET verify_token = lower(hex(randomblob(16))) WHERE verify_token IS NULL;
CREATE UNIQUE INDEX idx_prescriptions_token ON prescriptions(verify_token);

-- 3. appointments
ALTER TABLE appointments ADD COLUMN insurance_status TEXT;
ALTER TABLE appointments ADD COLUMN approval_no TEXT;
ALTER TABLE appointments ADD COLUMN reminded_at TEXT;

-- 4. urgent requests
CREATE TABLE urgent_requests (
  id          TEXT PRIMARY KEY,
  patient_id  TEXT NOT NULL REFERENCES patients(id),
  text        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'Open',   -- Open, Handled
  created_at  TEXT NOT NULL,
  created_by  TEXT,
  handled_at  TEXT,
  handled_by  TEXT,
  outcome     TEXT
);
CREATE INDEX idx_urgent_status ON urgent_requests(status, created_at);

-- 5. alert states
CREATE TABLE alert_states (
  user_id     TEXT NOT NULL,
  alert_id    TEXT NOT NULL,
  state       TEXT NOT NULL,                  -- seen, dismissed
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (user_id, alert_id)
);

-- 6. clinic settings (JSON values)
CREATE TABLE clinic_settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  updated_by  TEXT
);
INSERT INTO clinic_settings (key, value, updated_at) VALUES
  ('hours', '{"start":"09:00","end":"17:00","eveningEnd":"20:00","slotMin":20,"closedDays":[5]}', datetime('now')),
  ('supplier', '{"name":"","phone":"","email":""}', datetime('now'));

-- 7. purchase orders
CREATE TABLE purchase_orders (
  id          TEXT PRIMARY KEY,
  supplier    TEXT,
  items       TEXT NOT NULL,                  -- JSON [{ itemId, name, unit, quantity, unitPrice, cost }]
  total       REAL NOT NULL,
  status      TEXT NOT NULL DEFAULT 'Sent',
  created_at  TEXT NOT NULL,
  created_by  TEXT
);
