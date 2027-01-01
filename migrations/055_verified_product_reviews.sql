CREATE TABLE IF NOT EXISTS product_reviews (
  id BIGSERIAL PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  customer_user_id UUID NOT NULL,
  customer_name TEXT NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_title TEXT NOT NULL DEFAULT '',
  review_body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  moderated_at TIMESTAMPTZ,
  moderated_by TEXT,
  moderation_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, product_id, customer_user_id)
);
CREATE INDEX IF NOT EXISTS product_reviews_public_idx ON product_reviews(product_id, created_at DESC) WHERE status='approved';
CREATE INDEX IF NOT EXISTS product_reviews_moderation_idx ON product_reviews(status, created_at DESC);
REVOKE UPDATE, DELETE, TRUNCATE ON product_reviews FROM PUBLIC;
