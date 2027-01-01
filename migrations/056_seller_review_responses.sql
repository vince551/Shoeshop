ALTER TABLE product_reviews
  ADD COLUMN IF NOT EXISTS seller_response TEXT,
  ADD COLUMN IF NOT EXISTS seller_response_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS seller_response_by BIGINT REFERENCES marketplace_sellers(id) ON DELETE SET NULL;

ALTER TABLE product_reviews
  ADD CONSTRAINT product_reviews_seller_response_length
  CHECK (seller_response IS NULL OR char_length(seller_response) BETWEEN 1 AND 1200);
