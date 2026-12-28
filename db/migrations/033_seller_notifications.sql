-- Seller notification centre and database-driven marketplace event notifications.
CREATE TABLE IF NOT EXISTS marketplace_seller_notifications (
  id BIGSERIAL PRIMARY KEY,
  seller_id BIGINT NOT NULL REFERENCES marketplace_sellers(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id BIGINT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS marketplace_seller_notifications_feed_idx
  ON marketplace_seller_notifications(seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS marketplace_seller_notifications_unread_idx
  ON marketplace_seller_notifications(seller_id, created_at DESC)
  WHERE read_at IS NULL;

CREATE OR REPLACE FUNCTION notify_marketplace_seller_event()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_seller_id BIGINT;
  v_order_number TEXT;
  v_product_name TEXT;
  v_title TEXT;
  v_message TEXT;
  v_type TEXT;
  v_entity_type TEXT;
  v_entity_id BIGINT;
BEGIN
  IF TG_TABLE_NAME = 'marketplace_seller_orders' AND TG_OP = 'INSERT' THEN
    SELECT order_number INTO v_order_number FROM orders WHERE id = NEW.order_id;
    INSERT INTO marketplace_seller_notifications
      (seller_id, notification_type, title, message, entity_type, entity_id)
    VALUES (NEW.seller_id, 'new_order', 'New order received',
      'Order ' || COALESCE(v_order_number, '#' || NEW.order_id::TEXT) || ' contains one or more of your products.',
      'order', NEW.order_id);
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'marketplace_sellers' AND TG_OP = 'UPDATE'
     AND OLD.status IS DISTINCT FROM NEW.status THEN
    v_type := 'seller_status';
    v_title := CASE NEW.status WHEN 'approved' THEN 'Seller account approved'
      WHEN 'rejected' THEN 'Seller application not approved'
      WHEN 'suspended' THEN 'Seller account suspended'
      ELSE 'Seller account updated' END;
    v_message := CASE NEW.status WHEN 'approved' THEN 'Your seller account is approved. You can now manage listings and orders.'
      WHEN 'rejected' THEN 'Your seller application was not approved. Contact Shoeshop support for details.'
      WHEN 'suspended' THEN 'Your seller account has been suspended. Contact Shoeshop support for assistance.'
      ELSE 'Your seller account status has changed to ' || NEW.status || '.' END;
    INSERT INTO marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
    VALUES(NEW.id,v_type,v_title,v_message,'seller',NEW.id);
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'products' AND TG_OP = 'UPDATE'
     AND OLD.listing_status IS DISTINCT FROM NEW.listing_status
     AND NEW.seller_id IS NOT NULL
     AND NEW.listing_status IN ('approved','rejected','suspended') THEN
    v_product_name := NEW.name;
    v_type := 'listing_' || NEW.listing_status;
    v_title := CASE NEW.listing_status WHEN 'approved' THEN 'Product listing approved'
      WHEN 'rejected' THEN 'Product listing needs changes'
      ELSE 'Product listing suspended' END;
    v_message := CASE NEW.listing_status WHEN 'approved' THEN '"' || v_product_name || '" is approved and can be published.'
      WHEN 'rejected' THEN '"' || v_product_name || '" was not approved. Review the administrator note in My products.'
      ELSE '"' || v_product_name || '" has been suspended. Review the administrator note in My products.' END;
    INSERT INTO marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
    VALUES(NEW.seller_id,v_type,v_title,v_message,'product',NEW.id);
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'marketplace_listing_payments' AND TG_OP = 'UPDATE'
     AND OLD.payment_status IS DISTINCT FROM NEW.payment_status
     AND NEW.payment_status IN ('paid','failed','refunded') THEN
    v_type := 'listing_payment_' || NEW.payment_status;
    v_title := CASE NEW.payment_status WHEN 'paid' THEN 'Listing payment verified'
      WHEN 'failed' THEN 'Listing payment not verified'
      ELSE 'Listing payment refunded' END;
    v_message := CASE NEW.payment_status WHEN 'paid' THEN 'Your listing-plan payment of KSh ' || NEW.amount_kes || ' has been verified.'
      WHEN 'failed' THEN 'Your listing-plan payment needs attention. Check the payment history or contact the administrator.'
      ELSE 'Your listing-plan payment of KSh ' || NEW.amount_kes || ' was marked as refunded.' END;
    INSERT INTO marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
    VALUES(NEW.seller_id,v_type,v_title,v_message,'listing_payment',NEW.id);
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'marketplace_payout_requests' AND TG_OP = 'UPDATE'
     AND OLD.status IS DISTINCT FROM NEW.status THEN
    v_type := 'payout_' || NEW.status;
    v_title := CASE NEW.status WHEN 'approved' THEN 'Withdrawal approved'
      WHEN 'paid' THEN 'Withdrawal paid'
      WHEN 'rejected' THEN 'Withdrawal request declined'
      ELSE 'Withdrawal status updated' END;
    v_message := CASE NEW.status WHEN 'approved' THEN 'Your withdrawal request for KSh ' || NEW.amount_kes || ' has been approved.'
      WHEN 'paid' THEN 'Your withdrawal of KSh ' || NEW.amount_kes || ' has been marked as paid.'
      WHEN 'rejected' THEN 'Your withdrawal request for KSh ' || NEW.amount_kes || ' was declined. Check the admin note in Sales & payouts.'
      ELSE 'Your withdrawal request status changed to ' || NEW.status || '.' END;
    INSERT INTO marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
    VALUES(NEW.seller_id,v_type,v_title,v_message,'payout',NEW.id);
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'orders' AND TG_OP = 'UPDATE' THEN
    IF OLD.payment_status IS DISTINCT FROM NEW.payment_status AND NEW.payment_status IN ('paid','refunded') THEN
      v_type := 'order_payment_' || NEW.payment_status;
      v_title := CASE NEW.payment_status WHEN 'paid' THEN 'Customer payment confirmed' ELSE 'Customer payment refunded' END;
      v_message := CASE NEW.payment_status WHEN 'paid' THEN 'Payment for order ' || NEW.order_number || ' has been confirmed.'
        ELSE 'Payment for order ' || NEW.order_number || ' was marked as refunded.' END;
      INSERT INTO marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
      SELECT seller_id,v_type,v_title,v_message,'order',NEW.id FROM marketplace_seller_orders WHERE order_id=NEW.id;
    END IF;
    IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('completed','cancelled') THEN
      v_type := 'order_' || NEW.status;
      v_title := CASE NEW.status WHEN 'completed' THEN 'Order completed' ELSE 'Order cancelled' END;
      v_message := CASE NEW.status WHEN 'completed' THEN 'Order ' || NEW.order_number || ' is complete. Your eligible seller balance will reflect in Sales & payouts.'
        ELSE 'Order ' || NEW.order_number || ' was cancelled.' END;
      INSERT INTO marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
      SELECT seller_id,v_type,v_title,v_message,'order',NEW.id FROM marketplace_seller_orders WHERE order_id=NEW.id;
    END IF;
    RETURN NEW;
  END IF;

  RETURN COALESCE(NEW,OLD);
END;
$$;

DROP TRIGGER IF EXISTS marketplace_seller_order_notification ON marketplace_seller_orders;
CREATE TRIGGER marketplace_seller_order_notification
AFTER INSERT ON marketplace_seller_orders
FOR EACH ROW EXECUTE FUNCTION notify_marketplace_seller_event();

DROP TRIGGER IF EXISTS marketplace_seller_status_notification ON marketplace_sellers;
CREATE TRIGGER marketplace_seller_status_notification
AFTER UPDATE OF status ON marketplace_sellers
FOR EACH ROW EXECUTE FUNCTION notify_marketplace_seller_event();

DROP TRIGGER IF EXISTS marketplace_product_listing_notification ON products;
CREATE TRIGGER marketplace_product_listing_notification
AFTER UPDATE OF listing_status ON products
FOR EACH ROW EXECUTE FUNCTION notify_marketplace_seller_event();

DROP TRIGGER IF EXISTS marketplace_listing_payment_notification ON marketplace_listing_payments;
CREATE TRIGGER marketplace_listing_payment_notification
AFTER UPDATE OF payment_status ON marketplace_listing_payments
FOR EACH ROW EXECUTE FUNCTION notify_marketplace_seller_event();

DROP TRIGGER IF EXISTS marketplace_payout_notification ON marketplace_payout_requests;
CREATE TRIGGER marketplace_payout_notification
AFTER UPDATE OF status ON marketplace_payout_requests
FOR EACH ROW EXECUTE FUNCTION notify_marketplace_seller_event();

DROP TRIGGER IF EXISTS marketplace_order_event_notification ON orders;
CREATE TRIGGER marketplace_order_event_notification
AFTER UPDATE OF status, payment_status ON orders
FOR EACH ROW EXECUTE FUNCTION notify_marketplace_seller_event();
