ALTER TABLE marketplace_listing_payments ADD COLUMN IF NOT EXISTS payment_method TEXT;
ALTER TABLE marketplace_listing_payments ADD COLUMN IF NOT EXISTS admin_note TEXT;
ALTER TABLE marketplace_listing_payments ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
