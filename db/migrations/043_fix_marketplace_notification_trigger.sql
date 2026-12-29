-- Repair shared marketplace notification trigger dispatch.
-- Keep table-specific record fields inside their matching table branch so
-- PostgreSQL never evaluates fields against an unrelated trigger record.
CREATE OR REPLACE FUNCTION public.notify_marketplace_seller_event()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_order_number TEXT;
  v_product_name TEXT;
  v_title TEXT;
  v_message TEXT;
  v_type TEXT;
BEGIN
  IF TG_TABLE_NAME = 'marketplace_seller_orders' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT order_number INTO v_order_number FROM public.orders WHERE id = NEW.order_id;
      INSERT INTO public.marketplace_seller_notifications
        (seller_id, notification_type, title, message, entity_type, entity_id)
      VALUES (NEW.seller_id, 'new_order', 'New order received',
        'Order ' || COALESCE(v_order_number, '#' || NEW.order_id::TEXT) || ' contains one or more of your products.',
        'order', NEW.order_id);
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'marketplace_sellers' THEN
    IF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
      v_type := 'seller_status';
      v_title := CASE NEW.status WHEN 'approved' THEN 'Seller account approved'
        WHEN 'rejected' THEN 'Seller application not approved'
        WHEN 'suspended' THEN 'Seller account suspended'
        ELSE 'Seller account updated' END;
      v_message := CASE NEW.status WHEN 'approved' THEN 'Your seller account is approved. You can now manage listings and orders.'
        WHEN 'rejected' THEN 'Your seller application was not approved. Contact Shoeshop support for details.'
        WHEN 'suspended' THEN 'Your seller account has been suspended. Contact Shoeshop support for assistance.'
        ELSE 'Your seller account status has changed to ' || NEW.status || '.' END;
      INSERT INTO public.marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
      VALUES(NEW.id,v_type,v_title,v_message,'seller',NEW.id);
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'products' THEN
    IF TG_OP = 'UPDATE'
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
      INSERT INTO public.marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
      VALUES(NEW.seller_id,v_type,v_title,v_message,'product',NEW.id);
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'marketplace_listing_payments' THEN
    IF TG_OP = 'UPDATE'
       AND OLD.payment_status IS DISTINCT FROM NEW.payment_status
       AND NEW.payment_status IN ('paid','failed','refunded') THEN
      v_type := 'listing_payment_' || NEW.payment_status;
      v_title := CASE NEW.payment_status WHEN 'paid' THEN 'Listing payment verified'
        WHEN 'failed' THEN 'Listing payment not verified'
        ELSE 'Listing payment refunded' END;
      v_message := CASE NEW.payment_status WHEN 'paid' THEN 'Your listing-plan payment of KSh ' || NEW.amount_kes || ' has been verified.'
        WHEN 'failed' THEN 'Your listing-plan payment needs attention. Check the payment history or contact the administrator.'
        ELSE 'Your listing-plan payment of KSh ' || NEW.amount_kes || ' was marked as refunded.' END;
      INSERT INTO public.marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
      VALUES(NEW.seller_id,v_type,v_title,v_message,'listing_payment',NEW.id);
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'marketplace_payout_requests' THEN
    IF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
      v_type := 'payout_' || NEW.status;
      v_title := CASE NEW.status WHEN 'approved' THEN 'Withdrawal approved'
        WHEN 'paid' THEN 'Withdrawal paid'
        WHEN 'rejected' THEN 'Withdrawal request declined'
        ELSE 'Withdrawal status updated' END;
      v_message := CASE NEW.status WHEN 'approved' THEN 'Your withdrawal request for KSh ' || NEW.amount_kes || ' has been approved.'
        WHEN 'paid' THEN 'Your withdrawal of KSh ' || NEW.amount_kes || ' has been marked as paid.'
        WHEN 'rejected' THEN 'Your withdrawal request for KSh ' || NEW.amount_kes || ' was declined. Check the admin note in Sales & payouts.'
        ELSE 'Your withdrawal request status changed to ' || NEW.status || '.' END;
      INSERT INTO public.marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
      VALUES(NEW.seller_id,v_type,v_title,v_message,'payout',NEW.id);
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'orders' THEN
    IF TG_OP = 'UPDATE' THEN
      IF OLD.payment_status IS DISTINCT FROM NEW.payment_status AND NEW.payment_status IN ('paid','refunded') THEN
        v_type := 'order_payment_' || NEW.payment_status;
        v_title := CASE NEW.payment_status WHEN 'paid' THEN 'Customer payment confirmed' ELSE 'Customer payment refunded' END;
        v_message := CASE NEW.payment_status WHEN 'paid' THEN 'Payment for order ' || NEW.order_number || ' has been confirmed.'
          ELSE 'Payment for order ' || NEW.order_number || ' was marked as refunded.' END;
        INSERT INTO public.marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
        SELECT seller_id,v_type,v_title,v_message,'order',NEW.id
        FROM public.marketplace_seller_orders WHERE order_id=NEW.id;
      END IF;
      IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('completed','cancelled') THEN
        v_type := 'order_' || NEW.status;
        v_title := CASE NEW.status WHEN 'completed' THEN 'Order completed' ELSE 'Order cancelled' END;
        v_message := CASE NEW.status WHEN 'completed' THEN 'Order ' || NEW.order_number || ' is complete. Your eligible seller balance will reflect in Sales & payouts.'
          ELSE 'Order ' || NEW.order_number || ' was cancelled.' END;
        INSERT INTO public.marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
        SELECT seller_id,v_type,v_title,v_message,'order',NEW.id
        FROM public.marketplace_seller_orders WHERE order_id=NEW.id;
      END IF;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$function$;
