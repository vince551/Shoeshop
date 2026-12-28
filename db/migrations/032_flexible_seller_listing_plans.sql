-- Flexible seller listing plans: one-off product fees and time-based subscriptions.
-- Apply only to the isolated marketplace development database.
ALTER TABLE marketplace_listing_packages
  ADD COLUMN IF NOT EXISTS billing_type TEXT NOT NULL DEFAULT 'one_time'
    CHECK (billing_type IN ('one_time','subscription')),
  ADD COLUMN IF NOT EXISTS duration_days INTEGER;

UPDATE marketplace_listing_packages SET active=FALSE
WHERE code IN ('basic','standard','premium','business');

INSERT INTO marketplace_listing_packages(code,name,product_limit,fee_kes,active,billing_type,duration_days)
VALUES
 ('per_product','Pay per product',1,50,TRUE,'one_time',NULL),
 ('weekly','Weekly subscription',2147483647,300,TRUE,'subscription',7),
 ('monthly','Monthly subscription',2147483647,800,TRUE,'subscription',30),
 ('yearly','Yearly subscription',2147483647,7500,TRUE,'subscription',365)
ON CONFLICT (code) DO UPDATE SET
 name=EXCLUDED.name,product_limit=EXCLUDED.product_limit,
 fee_kes=EXCLUDED.fee_kes,active=TRUE,
 billing_type=EXCLUDED.billing_type,duration_days=EXCLUDED.duration_days;

CREATE TABLE IF NOT EXISTS marketplace_seller_subscriptions (
 id BIGSERIAL PRIMARY KEY,
 seller_id BIGINT NOT NULL REFERENCES marketplace_sellers(id),
 payment_id BIGINT NOT NULL UNIQUE REFERENCES marketplace_listing_payments(id),
 plan_code TEXT NOT NULL REFERENCES marketplace_listing_packages(code),
 amount_kes INTEGER NOT NULL CHECK (amount_kes >= 0),
 status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','cancelled')),
 started_at TIMESTAMPTZ NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CHECK (expires_at > started_at)
);
CREATE INDEX IF NOT EXISTS marketplace_seller_subscriptions_active_idx
 ON marketplace_seller_subscriptions(seller_id,status,expires_at DESC);

ALTER TABLE products ADD COLUMN IF NOT EXISTS listing_plan_type TEXT NOT NULL DEFAULT 'one_time' CHECK (listing_plan_type IN ('one_time','subscription'));
