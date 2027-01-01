CREATE TABLE IF NOT EXISTS marketplace_campaigns (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 3 AND 100),
  description TEXT NOT NULL DEFAULT '',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','ended')),
  minimum_discount_percent INTEGER NOT NULL DEFAULT 5 CHECK (minimum_discount_percent BETWEEN 1 AND 80),
  maximum_discount_percent INTEGER NOT NULL DEFAULT 70 CHECK (maximum_discount_percent BETWEEN 1 AND 90),
  seller_nominations_open BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at > starts_at),
  CHECK (maximum_discount_percent >= minimum_discount_percent)
);
CREATE INDEX IF NOT EXISTS marketplace_campaigns_live_idx
  ON marketplace_campaigns(status,starts_at,ends_at);
CREATE TABLE IF NOT EXISTS marketplace_campaign_products (
  id BIGSERIAL PRIMARY KEY,
  campaign_id BIGINT NOT NULL REFERENCES marketplace_campaigns(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  seller_id BIGINT NOT NULL REFERENCES marketplace_sellers(id) ON DELETE CASCADE,
  discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 1 AND 90),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','withdrawn')),
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(campaign_id,product_id)
);
CREATE INDEX IF NOT EXISTS marketplace_campaign_products_live_idx
  ON marketplace_campaign_products(campaign_id,status,product_id);
CREATE INDEX IF NOT EXISTS marketplace_campaign_products_seller_idx
  ON marketplace_campaign_products(seller_id,status,created_at DESC);
