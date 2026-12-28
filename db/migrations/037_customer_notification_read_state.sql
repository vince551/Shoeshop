-- Durable customer notification read state and feed indexes.
ALTER TABLE marketplace_customer_order_notifications
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS marketplace_customer_order_notifications_unread_idx
  ON marketplace_customer_order_notifications(order_id, created_at DESC)
  WHERE read_at IS NULL;
