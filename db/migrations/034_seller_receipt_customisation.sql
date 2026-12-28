ALTER TABLE marketplace_sellers
  ADD COLUMN IF NOT EXISTS business_address TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tax_pin TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS receipt_logo_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS receipt_footer TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS return_policy TEXT NOT NULL DEFAULT '';

COMMENT ON COLUMN marketplace_sellers.tax_pin IS 'Seller-provided tax PIN displayed on receipts; not verified by Shoeshop.';
