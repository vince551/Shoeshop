-- Direct seller payments: ShoeShop receives listing subscriptions only, never seller product-sale funds.
ALTER TABLE marketplace_sellers
  ADD COLUMN IF NOT EXISTS mpesa_number TEXT NOT NULL DEFAULT '';

ALTER TABLE marketplace_seller_orders
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending','paid','failed','refunded')),
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS payment_confirmed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS marketplace_seller_orders_payment_idx
  ON marketplace_seller_orders(seller_id,payment_status,created_at DESC);

ALTER TABLE marketplace_customer_order_notifications
  DROP CONSTRAINT IF EXISTS marketplace_customer_order_notifications_status_check;
ALTER TABLE marketplace_customer_order_notifications
  ADD CONSTRAINT marketplace_customer_order_notifications_status_check
  CHECK (status IN ('accepted','preparing','ready','delivered','cancelled','payment_paid'));

-- Retain historical ledger and payout records, but stop creating new commissions
-- or releasing platform-held seller balances. Product payments are settled directly.
DROP TRIGGER IF EXISTS orders_marketplace_commission_trigger ON orders;
DROP TRIGGER IF EXISTS orders_marketplace_payout_release_trigger ON orders;
