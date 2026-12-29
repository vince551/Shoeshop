-- Persist each customer's saved Shoeshop products.
CREATE TABLE IF NOT EXISTS public.marketplace_customer_favorites (
  user_id UUID NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS marketplace_customer_favorites_product_idx
  ON public.marketplace_customer_favorites(product_id);
