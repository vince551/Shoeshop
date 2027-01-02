-- Prevent one M-Pesa transaction code from being reused within either payment stream.
-- References are normalized to uppercase and trimmed to avoid case/spacing duplicates.
CREATE UNIQUE INDEX IF NOT EXISTS marketplace_listing_payment_reference_uidx
  ON marketplace_listing_payments (UPPER(BTRIM(payment_reference)))
  WHERE NULLIF(BTRIM(payment_reference), '') IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS marketplace_seller_order_payment_reference_uidx
  ON marketplace_seller_orders (UPPER(BTRIM(payment_reference)))
  WHERE NULLIF(BTRIM(payment_reference), '') IS NOT NULL;
