CREATE TABLE IF NOT EXISTS marketplace_seller_orders (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id),
  seller_id BIGINT NOT NULL REFERENCES marketplace_sellers(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','preparing','ready','delivered','cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(order_id,seller_id)
);
CREATE INDEX IF NOT EXISTS marketplace_seller_orders_seller_idx ON marketplace_seller_orders(seller_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS marketplace_seller_order_history (
  id BIGSERIAL PRIMARY KEY,
  seller_order_id BIGINT NOT NULL REFERENCES marketplace_seller_orders(id),
  status TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
