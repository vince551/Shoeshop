-- Zero-cost seller-managed delivery settings and shipment records.
-- No courier API, paid maps, SMS gateway or new service is required.
ALTER TABLE marketplace_sellers
  ADD COLUMN IF NOT EXISTS delivery_settings JSONB NOT NULL DEFAULT
    '{"delivery_enabled":true,"collection_enabled":true,"delivery_fee_kes":0,"free_delivery_from_kes":null,"delivery_areas":[],"estimated_days_min":1,"estimated_days_max":3,"collection_instructions":""}'::jsonb;

ALTER TABLE marketplace_seller_orders
  ADD COLUMN IF NOT EXISTS delivery_method TEXT,
  ADD COLUMN IF NOT EXISTS delivery_fee_kes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_area TEXT,
  ADD COLUMN IF NOT EXISTS delivery_note TEXT,
  ADD COLUMN IF NOT EXISTS courier_name TEXT,
  ADD COLUMN IF NOT EXISTS tracking_reference TEXT,
  ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS collection_instructions TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='marketplace_seller_orders_delivery_method_check') THEN
    ALTER TABLE marketplace_seller_orders
      ADD CONSTRAINT marketplace_seller_orders_delivery_method_check
      CHECK (delivery_method IS NULL OR delivery_method IN ('seller_delivery','courier','collection'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='marketplace_seller_orders_delivery_fee_check') THEN
    ALTER TABLE marketplace_seller_orders
      ADD CONSTRAINT marketplace_seller_orders_delivery_fee_check CHECK (delivery_fee_kes >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS marketplace_seller_orders_delivery_idx
  ON marketplace_seller_orders(status,dispatched_at,delivered_at);
