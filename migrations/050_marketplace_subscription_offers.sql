-- Time-limited subscription offers and automatic publishing under paid subscriptions.
ALTER TABLE marketplace_listing_packages
  ADD COLUMN IF NOT EXISTS offer_percent INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS offer_starts_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS offer_ends_at TIMESTAMPTZ;

ALTER TABLE marketplace_listing_packages
  DROP CONSTRAINT IF EXISTS marketplace_listing_packages_offer_percent_check;
ALTER TABLE marketplace_listing_packages
  ADD CONSTRAINT marketplace_listing_packages_offer_percent_check
  CHECK (offer_percent >= 0 AND offer_percent <= 90);

CREATE INDEX IF NOT EXISTS marketplace_listing_packages_active_offer_idx
  ON marketplace_listing_packages (offer_starts_at, offer_ends_at)
  WHERE offer_percent > 0;
