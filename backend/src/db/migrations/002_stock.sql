-- =========================================================
-- 002_stock.sql  (Member 2: assistant stock alerts)
-- Clinic supplies the assistant manages: category, unit and storage
-- place for each item, and a log of every use / restock.
-- =========================================================
ALTER TABLE stock_items ADD COLUMN category TEXT NOT NULL DEFAULT 'Consumables';
ALTER TABLE stock_items ADD COLUMN unit TEXT NOT NULL DEFAULT 'pieces';
ALTER TABLE stock_items ADD COLUMN location TEXT;
ALTER TABLE stock_items ADD COLUMN updated_by TEXT;

CREATE TABLE stock_movements (
  id              TEXT PRIMARY KEY,
  item_id         TEXT NOT NULL REFERENCES stock_items(id),
  change          INTEGER NOT NULL,          -- negative = used, positive = restocked
  reason          TEXT NOT NULL,             -- Used, Restocked, Expired / discarded, Count correction
  quantity_after  INTEGER NOT NULL,
  note            TEXT,
  user_id         TEXT,
  created_at      TEXT NOT NULL
);
CREATE INDEX idx_stock_movements_item ON stock_movements(item_id, created_at);
