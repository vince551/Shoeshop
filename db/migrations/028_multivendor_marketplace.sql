-- Multi-vendor marketplace foundation. Apply only to the development database after review.
CREATE TABLE IF NOT EXISTS marketplace_sellers (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','suspended','rejected')),
  terms_version TEXT NOT NULL,
  terms_accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS seller_id BIGINT REFERENCES marketplace_sellers(id),
  ADD COLUMN IF NOT EXISTS listing_status TEXT NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS listing_fee_kes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS listing_payment_status TEXT NOT NULL DEFAULT 'not_required',
  ADD COLUMN IF NOT EXISTS listing_payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS listing_review_note TEXT;

DO $$ BEGIN
  ALTER TABLE products ADD CONSTRAINT products_listing_status_check
    CHECK (listing_status IN ('pending_payment','pending_review','approved','rejected','suspended'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE products ADD CONSTRAINT products_listing_payment_status_check
    CHECK (listing_payment_status IN ('not_required','pending','paid','failed','refunded'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS products_seller_id_idx ON products(seller_id);
CREATE INDEX IF NOT EXISTS products_marketplace_review_idx ON products(listing_status, listing_payment_status);

CREATE TABLE IF NOT EXISTS marketplace_listing_packages (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  product_limit INTEGER NOT NULL CHECK (product_limit > 0),
  fee_kes INTEGER NOT NULL CHECK (fee_kes >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO marketplace_listing_packages(code,name,product_limit,fee_kes) VALUES
 ('basic','Basic',1,100),('standard','Standard',5,300),
 ('premium','Premium',10,500),('business','Business',25,1000)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS marketplace_listing_payments (
  id BIGSERIAL PRIMARY KEY,
  seller_id BIGINT NOT NULL REFERENCES marketplace_sellers(id),
  package_code TEXT NOT NULL REFERENCES marketplace_listing_packages(code),
  amount_kes INTEGER NOT NULL CHECK (amount_kes >= 0),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','failed','refunded')),
  payment_method TEXT,
  payment_reference TEXT,
  product_ids BIGINT[] NOT NULL DEFAULT '{}',
  verified_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS marketplace_listing_payments_seller_idx ON marketplace_listing_payments(seller_id,created_at DESC);

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS marketplace_commission_kes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seller_payout_kes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commission_recorded_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS marketplace_commission_ledger (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id),
  seller_id BIGINT REFERENCES marketplace_sellers(id),
  gross_sales_kes INTEGER NOT NULL CHECK (gross_sales_kes >= 0),
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 10.00 CHECK (commission_rate = 10.00),
  commission_kes INTEGER NOT NULL CHECK (commission_kes >= 0),
  seller_amount_kes INTEGER NOT NULL CHECK (seller_amount_kes >= 0),
  payout_status TEXT NOT NULL DEFAULT 'held' CHECK (payout_status IN ('held','eligible','requested','approved','paid','refunded','disputed')),
  payout_reference TEXT,
  payout_requested_at TIMESTAMPTZ,
  payout_paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(order_id,seller_id)
);
CREATE INDEX IF NOT EXISTS marketplace_commission_seller_idx ON marketplace_commission_ledger(seller_id,payout_status,created_at DESC);

CREATE TABLE IF NOT EXISTS marketplace_payout_requests (
  id BIGSERIAL PRIMARY KEY,
  seller_id BIGINT NOT NULL REFERENCES marketplace_sellers(id),
  amount_kes INTEGER NOT NULL CHECK (amount_kes > 0),
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','paid','rejected')),
  admin_note TEXT,
  payment_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A paid order creates one immutable 10% commission allocation per seller.
-- Owner-listed products (seller_id NULL) are also included in the platform share.
CREATE OR REPLACE FUNCTION public.record_marketplace_commission()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_commission INTEGER;
  v_seller_total INTEGER;
BEGIN
  IF NEW.payment_status = 'refunded' AND OLD.payment_status='paid' THEN
    UPDATE marketplace_commission_ledger
      SET payout_status=CASE WHEN payout_status IN ('paid','requested','approved') THEN 'disputed' ELSE 'refunded' END
      WHERE order_id=NEW.id AND payout_status NOT IN ('refunded','disputed');
  ELSIF NEW.payment_status = 'paid'
     AND OLD.payment_status IS DISTINCT FROM 'paid'
     AND NEW.status <> 'cancelled'
     AND NEW.commission_recorded_at IS NULL THEN
    INSERT INTO marketplace_commission_ledger
      (order_id,seller_id,gross_sales_kes,commission_rate,commission_kes,seller_amount_kes)
    SELECT NEW.id,p.seller_id,SUM(oi.line_total_kes)::INTEGER,10.00,
      ROUND(SUM(oi.line_total_kes)*0.10)::INTEGER,
      (SUM(oi.line_total_kes)-ROUND(SUM(oi.line_total_kes)*0.10))::INTEGER
    FROM order_items oi
    JOIN products p ON p.id=oi.product_id
    WHERE oi.order_id=NEW.id AND p.seller_id IS NOT NULL
    GROUP BY p.seller_id
    ON CONFLICT (order_id,seller_id) DO NOTHING;

    SELECT COALESCE(SUM(commission_kes),0),COALESCE(SUM(seller_amount_kes),0)
      INTO v_commission,v_seller_total
    FROM marketplace_commission_ledger WHERE order_id=NEW.id;

    UPDATE orders SET marketplace_commission_kes=v_commission,
      seller_payout_kes=v_seller_total,commission_recorded_at=NOW()
    WHERE id=NEW.id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS orders_marketplace_commission_trigger ON orders;
CREATE TRIGGER orders_marketplace_commission_trigger
AFTER UPDATE OF payment_status ON orders
FOR EACH ROW EXECUTE FUNCTION public.record_marketplace_commission();

CREATE OR REPLACE FUNCTION public.release_marketplace_payouts_on_completion()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed'
     AND NEW.payment_status='paid' THEN
    UPDATE marketplace_commission_ledger SET payout_status='eligible'
    WHERE order_id=NEW.id AND payout_status='held';
  ELSIF NEW.status='cancelled' AND OLD.status IS DISTINCT FROM 'cancelled'
     AND NEW.payment_status='paid' THEN
    UPDATE marketplace_commission_ledger SET payout_status='disputed'
    WHERE order_id=NEW.id AND payout_status IN ('held','eligible','requested','approved','paid');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orders_marketplace_payout_release_trigger ON orders;
CREATE TRIGGER orders_marketplace_payout_release_trigger
AFTER UPDATE OF status ON orders
FOR EACH ROW EXECUTE FUNCTION public.release_marketplace_payouts_on_completion();
