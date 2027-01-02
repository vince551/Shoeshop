ALTER TABLE marketplace_sellers
  ADD COLUMN IF NOT EXISTS receipt_design JSONB NOT NULL DEFAULT
  '{"layout":"80mm","accent":"#173b2b","heading":"CUSTOMER RECEIPT"}'::jsonb;
