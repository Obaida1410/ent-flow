-- =========================================================
-- 003_v26.sql  (v2.6)
-- 1. Stock items get a unit price (EGP) so the administrator sees
--    what each order will cost.
-- 2. "Company contract" and the other insurers become insurance types:
--    payer is now Self-pay, Charity or "Insurance: <type>".
-- =========================================================
ALTER TABLE stock_items ADD COLUMN unit_price REAL;
UPDATE stock_items SET unit_price = CASE
  WHEN lower(name) LIKE '%specul%' THEN 15
  WHEN lower(name) LIKE '%nasal packing%' THEN 85
  WHEN lower(name) LIKE '%saline%' THEN 25
  WHEN lower(name) LIKE '%syringe%' THEN 40
  WHEN lower(name) LIKE '%tongue%' THEN 1
  WHEN lower(name) LIKE '%lidocaine%' THEN 180
  WHEN lower(name) LIKE '%ear drops%' THEN 45
  WHEN lower(name) LIKE '%headphone%' THEN 3
  WHEN lower(name) LIKE '%gloves%' THEN 120
  WHEN lower(name) LIKE '%silver nitrate%' THEN 95
  ELSE 20 END;

UPDATE patients SET payer = 'Insurance: ' || payer
 WHERE payer IN ('Private insurance', 'Company contract', 'Universal Health Insurance', 'Syndicate');
