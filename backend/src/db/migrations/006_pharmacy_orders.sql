-- =========================================================
-- 006_pharmacy_orders.sql  (v2.7, doctor's request)
-- A partner pharmacy works like a real pharmacy: every prescription sent
-- to it becomes an order with a status (Received -> Preparing -> Ready /
-- Out for delivery -> Dispensed, or Cannot fill / Cancelled), per-medicine
-- availability, substitutes, prices, and a timeline.
-- drug_photos: the pharmacy's own photo of the box it stocks.
-- =========================================================
CREATE TABLE pharmacy_orders (
  id               TEXT PRIMARY KEY,
  prescription_id  TEXT NOT NULL REFERENCES prescriptions(id),
  pharmacy_user_id TEXT NOT NULL REFERENCES users(id),
  status           TEXT NOT NULL DEFAULT 'Received',
  fulfilment       TEXT NOT NULL DEFAULT 'Pickup',
  address          TEXT,
  patient_note     TEXT,
  pharmacist_note  TEXT,
  total_egp        REAL,
  sent_by          TEXT REFERENCES users(id),
  sent_by_role     TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  ready_at         TEXT,
  dispensed_at     TEXT
);
CREATE INDEX idx_pharmacy_orders_pharmacy ON pharmacy_orders(pharmacy_user_id, status);
CREATE INDEX idx_pharmacy_orders_rx ON pharmacy_orders(prescription_id);

CREATE TABLE pharmacy_order_items (
  order_id    TEXT NOT NULL REFERENCES pharmacy_orders(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  drug        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'Pending',
  substitute  TEXT,
  quantity    INTEGER NOT NULL DEFAULT 1,
  price_egp   REAL,
  PRIMARY KEY (order_id, position)
);

CREATE TABLE pharmacy_order_events (
  order_id  TEXT NOT NULL REFERENCES pharmacy_orders(id) ON DELETE CASCADE,
  at        TEXT NOT NULL,
  status    TEXT NOT NULL,
  note      TEXT,
  by_name   TEXT
);
CREATE INDEX idx_pharmacy_order_events ON pharmacy_order_events(order_id, at);

CREATE TABLE drug_photos (
  drug_key    TEXT PRIMARY KEY,
  drug_name   TEXT NOT NULL,
  mime        TEXT NOT NULL,
  data        TEXT NOT NULL,
  uploaded_by TEXT REFERENCES users(id),
  updated_at  TEXT NOT NULL
);
