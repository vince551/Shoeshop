-- Persistent administrator notification centre for marketplace events.
CREATE TABLE IF NOT EXISTS marketplace_admin_notifications (
  id BIGSERIAL PRIMARY KEY,
  notification_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id BIGINT,
  read_at TIMESTAMPTZ,
  cleared_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS marketplace_admin_notifications_feed_idx
  ON marketplace_admin_notifications(created_at DESC) WHERE cleared_at IS NULL;

CREATE OR REPLACE FUNCTION notify_marketplace_admin_event()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME='marketplace_sellers' AND TG_OP='INSERT'
     AND NEW.status NOT IN ('approved','rejected','suspended') THEN
    INSERT INTO marketplace_admin_notifications(notification_type,title,message,entity_type,entity_id)
    VALUES('seller_pending','Seller approval required',
      COALESCE(NEW.display_name,'A seller') || ' has submitted a shop application for review.',
      'seller',NEW.id);
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME='marketplace_sellers' AND TG_OP='UPDATE'
     AND OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO marketplace_admin_notifications(notification_type,title,message,entity_type,entity_id)
    VALUES('seller_status','Seller application updated',
      COALESCE(NEW.display_name,'A seller') || '''s application status changed to ' || NEW.status || '.',
      'seller',NEW.id);
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME='marketplace_listing_payments' AND TG_OP='INSERT' THEN
    INSERT INTO marketplace_admin_notifications(notification_type,title,message,entity_type,entity_id)
    SELECT 'listing_payment_pending','Listing payment submitted',
      s.display_name || ' submitted a listing payment of KSh ' || NEW.amount_kes || ' for verification.',
      'listing_payment',NEW.id FROM marketplace_sellers s WHERE s.id=NEW.seller_id;
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME='products' AND TG_OP='INSERT' AND NEW.seller_id IS NOT NULL THEN
    INSERT INTO marketplace_admin_notifications(notification_type,title,message,entity_type,entity_id)
    SELECT 'product_pending_review','Product review required',
      s.display_name || ' submitted "' || NEW.name || '" for listing review.',
      'product',NEW.id FROM marketplace_sellers s WHERE s.id=NEW.seller_id;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS marketplace_admin_seller_insert_notification ON marketplace_sellers;
CREATE TRIGGER marketplace_admin_seller_insert_notification
AFTER INSERT ON marketplace_sellers FOR EACH ROW EXECUTE FUNCTION notify_marketplace_admin_event();
DROP TRIGGER IF EXISTS marketplace_admin_seller_update_notification ON marketplace_sellers;
CREATE TRIGGER marketplace_admin_seller_update_notification
AFTER UPDATE OF status ON marketplace_sellers FOR EACH ROW EXECUTE FUNCTION notify_marketplace_admin_event();
DROP TRIGGER IF EXISTS marketplace_admin_listing_payment_notification ON marketplace_listing_payments;
CREATE TRIGGER marketplace_admin_listing_payment_notification
AFTER INSERT ON marketplace_listing_payments FOR EACH ROW EXECUTE FUNCTION notify_marketplace_admin_event();
DROP TRIGGER IF EXISTS marketplace_admin_product_insert_notification ON products;
CREATE TRIGGER marketplace_admin_product_insert_notification
AFTER INSERT ON products FOR EACH ROW EXECUTE FUNCTION notify_marketplace_admin_event();

-- Backfill applications that were already pending before this migration.
INSERT INTO marketplace_admin_notifications(notification_type,title,message,entity_type,entity_id)
SELECT 'seller_pending','Seller approval required',
       COALESCE(s.display_name,'A seller') || ' has a shop application awaiting review.',
       'seller',s.id
FROM marketplace_sellers s
WHERE s.status NOT IN ('approved','rejected','suspended')
  AND NOT EXISTS (
    SELECT 1 FROM marketplace_admin_notifications n
    WHERE n.entity_type='seller' AND n.entity_id=s.id
      AND n.notification_type='seller_pending' AND n.cleared_at IS NULL
  );
