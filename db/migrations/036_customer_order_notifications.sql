-- Customer-facing in-app notifications for seller fulfilment milestones.
CREATE TABLE IF NOT EXISTS marketplace_customer_order_notifications (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  seller_order_id BIGINT NOT NULL REFERENCES marketplace_seller_orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('accepted','preparing','ready','delivered','cancelled')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS marketplace_customer_order_notifications_feed_idx ON marketplace_customer_order_notifications(order_id, created_at DESC);
CREATE OR REPLACE FUNCTION notify_customer_seller_fulfilment()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE v_order_id BIGINT; v_seller_name TEXT; v_title TEXT; v_message TEXT;
BEGIN
  SELECT so.order_id, ms.display_name INTO v_order_id, v_seller_name
  FROM marketplace_seller_orders so JOIN marketplace_sellers ms ON ms.id=so.seller_id
  WHERE so.id=NEW.seller_order_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  v_title := CASE NEW.status
    WHEN 'accepted' THEN v_seller_name || ' accepted your order'
    WHEN 'preparing' THEN v_seller_name || ' started preparing your order'
    WHEN 'ready' THEN v_seller_name || ' marked your items ready'
    WHEN 'delivered' THEN v_seller_name || ' marked your items delivered'
    WHEN 'cancelled' THEN v_seller_name || ' cancelled their part of the order' END;
  v_message := CASE NEW.status
    WHEN 'accepted' THEN 'Your items are now accepted and will move into preparation.'
    WHEN 'preparing' THEN 'Your items are being prepared. Check back for the next update.'
    WHEN 'ready' THEN 'Your items are ready. Collection or delivery arrangements may now be coordinated.'
    WHEN 'delivered' THEN 'The seller has marked these items as delivered. Shoeshop administration still verifies and completes the overall order.'
    WHEN 'cancelled' THEN 'This seller has cancelled their part of the order. Contact Shoeshop if you need assistance.' END;
  INSERT INTO marketplace_customer_order_notifications(order_id,seller_order_id,status,title,message)
  VALUES(v_order_id,NEW.seller_order_id,NEW.status,v_title,v_message);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS marketplace_customer_seller_fulfilment_notification ON marketplace_seller_order_history;
CREATE TRIGGER marketplace_customer_seller_fulfilment_notification AFTER INSERT ON marketplace_seller_order_history FOR EACH ROW EXECUTE FUNCTION notify_customer_seller_fulfilment();
