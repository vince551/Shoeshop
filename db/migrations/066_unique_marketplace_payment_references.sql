-- Globally prevent an M-Pesa transaction code from being reused across
-- ShoeShop owner orders, seller subscriptions/listing payments and seller orders.
-- Existing production data was audited before adding this registry; no references
-- or duplicates currently exist in any of the three payment streams.

CREATE TABLE IF NOT EXISTS public.marketplace_payment_reference_registry (
  normalized_reference TEXT PRIMARY KEY,
  source_table TEXT NOT NULL CHECK (source_table IN ('orders','marketplace_listing_payments','marketplace_seller_orders')),
  source_id BIGINT NOT NULL,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_table, source_id)
);

CREATE OR REPLACE FUNCTION public.sync_marketplace_payment_reference()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_reference TEXT;
BEGIN
  IF TG_OP='DELETE' THEN
    DELETE FROM public.marketplace_payment_reference_registry
    WHERE source_table=TG_TABLE_NAME AND source_id=OLD.id;
    RETURN OLD;
  END IF;

  v_reference:=NULLIF(UPPER(BTRIM(NEW.payment_reference)), '');
  DELETE FROM public.marketplace_payment_reference_registry
  WHERE source_table=TG_TABLE_NAME AND source_id=NEW.id;

  IF v_reference IS NOT NULL THEN
    INSERT INTO public.marketplace_payment_reference_registry(normalized_reference,source_table,source_id)
    VALUES(v_reference,TG_TABLE_NAME,NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

-- Backfill first. A duplicate would abort the migration rather than silently
-- allow an ambiguous payment reference.
INSERT INTO public.marketplace_payment_reference_registry(normalized_reference,source_table,source_id)
SELECT refs.normalized_reference,refs.source_table,refs.source_id
FROM (
  SELECT UPPER(BTRIM(payment_reference)) AS normalized_reference,'orders'::TEXT AS source_table,id AS source_id
  FROM public.orders WHERE NULLIF(BTRIM(payment_reference),'') IS NOT NULL
  UNION ALL
  SELECT UPPER(BTRIM(payment_reference)),'marketplace_listing_payments'::TEXT,id
  FROM public.marketplace_listing_payments WHERE NULLIF(BTRIM(payment_reference),'') IS NOT NULL
  UNION ALL
  SELECT UPPER(BTRIM(payment_reference)),'marketplace_seller_orders'::TEXT,id
  FROM public.marketplace_seller_orders WHERE NULLIF(BTRIM(payment_reference),'') IS NOT NULL
) refs
WHERE NOT EXISTS (
  SELECT 1 FROM public.marketplace_payment_reference_registry existing
  WHERE existing.normalized_reference=refs.normalized_reference
    AND existing.source_table=refs.source_table
    AND existing.source_id=refs.source_id
);

DROP TRIGGER IF EXISTS orders_payment_reference_registry ON public.orders;
CREATE TRIGGER orders_payment_reference_registry
AFTER INSERT OR UPDATE OF payment_reference OR DELETE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.sync_marketplace_payment_reference();

DROP TRIGGER IF EXISTS listing_payment_reference_registry ON public.marketplace_listing_payments;
CREATE TRIGGER listing_payment_reference_registry
AFTER INSERT OR UPDATE OF payment_reference OR DELETE ON public.marketplace_listing_payments
FOR EACH ROW EXECUTE FUNCTION public.sync_marketplace_payment_reference();

DROP TRIGGER IF EXISTS seller_order_payment_reference_registry ON public.marketplace_seller_orders;
CREATE TRIGGER seller_order_payment_reference_registry
AFTER INSERT OR UPDATE OF payment_reference OR DELETE ON public.marketplace_seller_orders
FOR EACH ROW EXECUTE FUNCTION public.sync_marketplace_payment_reference();

-- ShoeShop PayBill/admin payment records apply only to ShoeShop-owned products.
-- Independent seller payments are recorded against their seller-order rows instead.
CREATE OR REPLACE FUNCTION public.set_shop_order_payment(
  p_order_id BIGINT,
  p_payment_status TEXT,
  p_payment_method TEXT DEFAULT NULL,
  p_payment_reference TEXT DEFAULT NULL,
  p_payment_note TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
AS $function$
DECLARE
  v_order RECORD;
  v_owner_amount BIGINT;
BEGIN
  IF p_payment_status NOT IN ('not_started','pending','paid','failed','cancelled','refunded') THEN
    RAISE EXCEPTION 'Invalid payment status.' USING ERRCODE='22023';
  END IF;
  IF p_payment_method IS NOT NULL AND p_payment_method NOT IN ('manual_later','cash','bank_transfer','mpesa_manual') THEN
    RAISE EXCEPTION 'Invalid payment method.' USING ERRCODE='22023';
  END IF;
  IF length(COALESCE(p_payment_reference,''))>120 OR length(COALESCE(p_payment_note,''))>500 THEN
    RAISE EXCEPTION 'Payment reference or note is too long.' USING ERRCODE='22023';
  END IF;

  SELECT id,order_number,status,payment_status,payment_method,payment_reference,payment_recorded_at,payment_note
  INTO v_order FROM public.orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

  IF p_payment_status='paid' AND COALESCE(p_payment_method,v_order.payment_method) NOT IN ('cash','bank_transfer','mpesa_manual') THEN
    RAISE EXCEPTION 'Select a confirmed payment method before recording payment as paid.' USING ERRCODE='22023';
  END IF;
  IF p_payment_status='paid' AND COALESCE(p_payment_method,v_order.payment_method)='mpesa_manual'
     AND length(BTRIM(COALESCE(NULLIF(BTRIM(p_payment_reference),''),v_order.payment_reference,'')))<6 THEN
    RAISE EXCEPTION 'Enter a valid M-Pesa transaction reference before recording payment.' USING ERRCODE='22023';
  END IF;

  IF p_payment_status IN ('paid','refunded') THEN
    SELECT COALESCE(SUM(oi.line_total_kes),0)::BIGINT INTO v_owner_amount
    FROM public.order_items oi
    JOIN public.products p ON p.id=oi.product_id
    WHERE oi.order_id=p_order_id AND p.seller_id IS NULL;
    IF v_owner_amount<=0 THEN
      RAISE EXCEPTION 'This order has no ShoeShop-owned products. The independent seller records their own payment.' USING ERRCODE='22023';
    END IF;
  END IF;

  IF v_order.status='cancelled' THEN
    RAISE EXCEPTION 'Payment cannot be changed for a cancelled order.' USING ERRCODE='22023';
  END IF;
  IF v_order.payment_status='refunded' THEN
    RAISE EXCEPTION 'A refunded payment is final and cannot be changed.' USING ERRCODE='22023';
  END IF;
  IF v_order.payment_status='paid' AND p_payment_status='paid' AND (
    (p_payment_method IS NOT NULL AND p_payment_method IS DISTINCT FROM v_order.payment_method)
    OR (NULLIF(BTRIM(p_payment_reference),'') IS NOT NULL AND NULLIF(BTRIM(p_payment_reference),'') IS DISTINCT FROM v_order.payment_reference)
  ) THEN
    RAISE EXCEPTION 'Confirmed payment details are locked. Contact support if a correction is required.' USING ERRCODE='22023';
  END IF;
  IF v_order.payment_status='paid' AND p_payment_status NOT IN ('paid','refunded') THEN
    RAISE EXCEPTION 'A paid order can only remain paid or be marked refunded.' USING ERRCODE='22023';
  END IF;
  IF p_payment_status='refunded' AND v_order.payment_status<>'paid' THEN
    RAISE EXCEPTION 'Only a paid order can be marked as refunded.' USING ERRCODE='22023';
  END IF;

  UPDATE public.orders SET
    payment_status=p_payment_status,
    payment_method=COALESCE(p_payment_method,payment_method),
    payment_reference=CASE WHEN p_payment_status='paid' AND NULLIF(BTRIM(p_payment_reference),'') IS NOT NULL THEN NULLIF(BTRIM(p_payment_reference),'') ELSE payment_reference END,
    payment_recorded_at=CASE WHEN p_payment_status='paid' THEN COALESCE(payment_recorded_at,NOW()) ELSE payment_recorded_at END,
    payment_note=CASE WHEN p_payment_status='paid' THEN NULLIF(BTRIM(p_payment_note),'') ELSE payment_note END,
    updated_at=NOW()
  WHERE id=p_order_id
  RETURNING id,order_number,status,payment_status,payment_method,payment_reference,payment_recorded_at,payment_note
  INTO v_order;

  RETURN jsonb_build_object(
    'id',v_order.id,'orderNumber',v_order.order_number,'status',v_order.status,
    'paymentStatus',v_order.payment_status,'paymentMethod',v_order.payment_method,
    'paymentReference',v_order.payment_reference,'paymentRecordedAt',v_order.payment_recorded_at,
    'paymentNote',v_order.payment_note
  );
END
$function$;


-- Verify a listing payment, create its subscription and allocate product slots
-- in one PostgreSQL transaction. A retry cannot leave a paid payment without
-- its subscription or a partially applied listing allowance.
CREATE OR REPLACE FUNCTION public.marketplace_verify_listing_payment(
  p_payment_id BIGINT,
  p_new_status TEXT,
  p_admin_note TEXT
) RETURNS JSONB
LANGUAGE plpgsql
AS $function$
DECLARE
  v_seller_id BIGINT;
  v_payment marketplace_listing_payments%ROWTYPE;
  v_package marketplace_listing_packages%ROWTYPE;
  v_starts_at TIMESTAMPTZ;
  v_duration INTEGER;
BEGIN
  IF p_new_status NOT IN ('paid','failed') THEN
    RETURN jsonb_build_object('result','invalid_status');
  END IF;

  SELECT seller_id INTO v_seller_id
  FROM marketplace_listing_payments WHERE id=p_payment_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','not_found'); END IF;

  PERFORM 1 FROM marketplace_sellers WHERE id=v_seller_id FOR UPDATE;
  SELECT * INTO v_payment FROM marketplace_listing_payments WHERE id=p_payment_id FOR UPDATE;

  IF v_payment.payment_status='paid' THEN
    RETURN jsonb_build_object('result','already_verified');
  END IF;
  IF v_payment.payment_status NOT IN ('pending','failed')
     OR NULLIF(BTRIM(v_payment.payment_reference),'') IS NULL THEN
    RETURN jsonb_build_object('result','not_verifiable');
  END IF;

  SELECT * INTO v_package FROM marketplace_listing_packages WHERE code=v_payment.package_code;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','plan_missing'); END IF;

  IF p_new_status='paid' AND v_package.billing_type='subscription' THEN
    v_duration:=COALESCE(v_package.duration_days,0);
    IF v_duration<1 THEN RETURN jsonb_build_object('result','duration_missing'); END IF;

    SELECT GREATEST(NOW(),COALESCE(MAX(expires_at),NOW())) INTO v_starts_at
    FROM marketplace_seller_subscriptions
    WHERE seller_id=v_seller_id AND status='active' AND expires_at>NOW();

    INSERT INTO marketplace_seller_subscriptions(
      seller_id,payment_id,plan_code,amount_kes,started_at,expires_at
    ) VALUES (
      v_seller_id,v_payment.id,v_payment.package_code,v_payment.amount_kes,
      v_starts_at,v_starts_at+(v_duration*INTERVAL '1 day')
    );

    WITH eligible AS (
      SELECT id,ROW_NUMBER() OVER (ORDER BY created_at,id) AS slot_number
      FROM products
      WHERE seller_id=v_seller_id AND listing_status NOT IN ('rejected','suspended')
    )
    UPDATE products p SET
      listing_plan_type='subscription',
      listing_payment_status='paid',
      listing_status=CASE WHEN e.slot_number<=v_package.product_limit THEN 'approved' ELSE 'pending_review' END,
      active=(e.slot_number<=v_package.product_limit),
      listing_review_note=CASE WHEN e.slot_number<=v_package.product_limit THEN NULL ELSE 'This product is waiting for an available slot under the seller subscription.' END,
      updated_at=NOW()
    FROM eligible e WHERE p.id=e.id;
  END IF;

  UPDATE marketplace_listing_payments SET
    payment_status=p_new_status,
    verified_by_admin=TRUE,
    verified_at=NOW(),
    admin_note=p_admin_note
  WHERE id=p_payment_id
  RETURNING * INTO v_payment;

  RETURN jsonb_build_object('result','updated','payment',jsonb_build_object(
    'id',v_payment.id,'seller_id',v_payment.seller_id,'package_code',v_payment.package_code,
    'amount_kes',v_payment.amount_kes,'payment_status',v_payment.payment_status
  ));
END
$function$;


-- Reconcile expired subscription state when a seller opens their dashboard.
CREATE OR REPLACE FUNCTION public.marketplace_expire_seller_subscription(
  p_seller_id BIGINT
) RETURNS JSONB
LANGUAGE plpgsql
AS $function$
DECLARE
  v_expired INTEGER;
  v_deactivated INTEGER;
BEGIN
  UPDATE marketplace_seller_subscriptions
  SET status='expired'
  WHERE seller_id=p_seller_id AND status='active' AND expires_at<=NOW();
  GET DIAGNOSTICS v_expired=ROW_COUNT;

  UPDATE products p SET active=FALSE,updated_at=NOW()
  WHERE p.seller_id=p_seller_id AND p.listing_plan_type='subscription' AND p.active=TRUE
    AND NOT EXISTS (
      SELECT 1 FROM marketplace_seller_subscriptions ss
      WHERE ss.seller_id=p_seller_id AND ss.status='active' AND ss.expires_at>NOW()
    );
  GET DIAGNOSTICS v_deactivated=ROW_COUNT;

  RETURN jsonb_build_object('expired_subscriptions',v_expired,'deactivated_products',v_deactivated);
END
$function$;


-- Serialize seller payment confirmation and customer cancellation by locking
-- the parent order before the seller fulfilment row.
CREATE OR REPLACE FUNCTION public.marketplace_confirm_seller_order_payment(
  p_seller_id BIGINT,
  p_seller_order_id BIGINT,
  p_payment_reference TEXT
) RETURNS JSONB
LANGUAGE plpgsql
AS $function$
DECLARE
  v_order_id BIGINT;
  v_parent_status TEXT;
  v_order marketplace_seller_orders%ROWTYPE;
BEGIN
  IF length(BTRIM(COALESCE(p_payment_reference,'')))<6 THEN
    RETURN jsonb_build_object('result','invalid_reference');
  END IF;

  SELECT order_id INTO v_order_id
  FROM marketplace_seller_orders
  WHERE id=p_seller_order_id AND seller_id=p_seller_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','not_found'); END IF;

  SELECT status INTO v_parent_status
  FROM orders WHERE id=v_order_id FOR UPDATE;
  IF NOT FOUND OR v_parent_status='cancelled' THEN
    RETURN jsonb_build_object('result','order_cancelled');
  END IF;

  SELECT * INTO v_order
  FROM marketplace_seller_orders
  WHERE id=p_seller_order_id AND seller_id=p_seller_id
  FOR UPDATE;
  IF NOT FOUND OR v_order.status='cancelled' THEN
    RETURN jsonb_build_object('result','order_cancelled');
  END IF;
  IF v_order.payment_status='paid' THEN
    RETURN jsonb_build_object('result','already_paid');
  END IF;
  IF v_order.payment_status='refunded' THEN
    RETURN jsonb_build_object('result','already_refunded');
  END IF;

  UPDATE marketplace_seller_orders
  SET payment_status='paid',payment_reference=UPPER(BTRIM(p_payment_reference)),
      payment_confirmed_at=NOW(),updated_at=NOW()
  WHERE id=p_seller_order_id
  RETURNING * INTO v_order;

  INSERT INTO marketplace_customer_order_notifications(
    order_id,seller_order_id,status,title,message
  ) VALUES (
    v_order.order_id,v_order.id,'payment_paid','Seller payment confirmed',
    'The seller has confirmed receiving your direct M-Pesa payment for this order.'
  );

  RETURN jsonb_build_object('result','updated','seller_order',jsonb_build_object(
    'id',v_order.id,'order_id',v_order.order_id,'payment_status',v_order.payment_status,
    'payment_reference',v_order.payment_reference,'payment_confirmed_at',v_order.payment_confirmed_at
  ));
END
$function$;

-- Customer cancellation must not bypass the seller's direct-payment guard.
-- If cancellation is allowed, close all seller fulfilment rows and write their
-- status history in the same transaction as the parent order/stock update.
CREATE OR REPLACE FUNCTION public.set_shop_order_status(
  p_order_id BIGINT,
  p_status TEXT
) RETURNS JSONB
LANGUAGE plpgsql
AS $function$
DECLARE
  v_order RECORD;
  v_current_rank INTEGER;
  v_next_rank INTEGER;
  v_owner_amount BIGINT;
BEGIN
  IF p_status NOT IN ('pending','confirmed','processing','ready','completed','cancelled') THEN
    RAISE EXCEPTION 'Invalid order status.' USING ERRCODE='22023';
  END IF;

  SELECT id,order_number,status,payment_status,stock_reserved,stock_released
  INTO v_order FROM public.orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

  -- Lock seller fulfilment rows after the parent order to serialize against
  -- marketplace_confirm_seller_order_payment().
  PERFORM 1 FROM public.marketplace_seller_orders
  WHERE order_id=p_order_id FOR UPDATE;

  IF v_order.status='cancelled' AND p_status<>'cancelled' THEN
    RAISE EXCEPTION 'A cancelled order cannot be reopened. Create a new order instead.' USING ERRCODE='22023';
  END IF;
  IF v_order.status='completed' AND p_status<>'completed' THEN
    RAISE EXCEPTION 'A completed order is final and cannot be changed.' USING ERRCODE='22023';
  END IF;
  IF p_status='cancelled' AND v_order.payment_status='paid' THEN
    RAISE EXCEPTION 'Record the ShoeShop payment refund before cancelling this order.' USING ERRCODE='22023';
  END IF;
  IF p_status='cancelled' AND EXISTS(
    SELECT 1 FROM marketplace_seller_orders
    WHERE order_id=p_order_id AND payment_status='paid'
  ) THEN
    RAISE EXCEPTION 'A seller has already confirmed direct payment. Contact the seller to resolve the refund before cancelling this order.' USING ERRCODE='22023';
  END IF;
  IF p_status='cancelled' AND EXISTS(
    SELECT 1 FROM marketplace_seller_orders
    WHERE order_id=p_order_id AND status='delivered'
  ) THEN
    RAISE EXCEPTION 'A seller has already marked this order delivered. Contact support to resolve it.' USING ERRCODE='22023';
  END IF;

  v_current_rank:=CASE v_order.status WHEN 'pending' THEN 1 WHEN 'confirmed' THEN 2 WHEN 'processing' THEN 3 WHEN 'ready' THEN 4 WHEN 'completed' THEN 5 ELSE 0 END;
  v_next_rank:=CASE p_status WHEN 'pending' THEN 1 WHEN 'confirmed' THEN 2 WHEN 'processing' THEN 3 WHEN 'ready' THEN 4 WHEN 'completed' THEN 5 ELSE 0 END;
  IF p_status<>'cancelled' AND v_next_rank<v_current_rank THEN
    RAISE EXCEPTION 'Order progress cannot move backwards.' USING ERRCODE='22023';
  END IF;
  IF p_status='completed' THEN
    SELECT COALESCE(SUM(oi.line_total_kes),0)::BIGINT INTO v_owner_amount
    FROM public.order_items oi JOIN public.products p ON p.id=oi.product_id
    WHERE oi.order_id=p_order_id AND p.seller_id IS NULL;
    IF v_order.status<>'ready' OR (v_owner_amount>0 AND v_order.payment_status<>'paid') THEN
      RAISE EXCEPTION 'An order can only be completed after it is ready and all ShoeShop-owned products are paid.' USING ERRCODE='22023';
    END IF;
  END IF;

  IF p_status='cancelled' THEN
    IF v_order.stock_reserved AND NOT v_order.stock_released THEN
      UPDATE public.product_variants pv SET stock_quantity=pv.stock_quantity+oi.reserved_stock_quantity,updated_at=NOW()
      FROM public.order_items oi
      WHERE oi.order_id=v_order.id AND oi.variant_id=pv.id AND oi.reserved_stock_quantity>0;

      UPDATE public.products p SET stock_quantity=p.stock_quantity+oi.reserved_stock_quantity,updated_at=NOW()
      FROM public.order_items oi
      WHERE oi.order_id=v_order.id AND oi.product_id=p.id AND oi.variant_id IS NULL
        AND p.stock_quantity IS NOT NULL AND oi.reserved_stock_quantity>0;

      UPDATE public.orders SET stock_released=TRUE WHERE id=v_order.id;
    END IF;

    WITH cancelled_seller_orders AS (
      UPDATE public.marketplace_seller_orders
      SET status='cancelled',updated_at=NOW()
      WHERE order_id=v_order.id AND status NOT IN ('cancelled','delivered')
      RETURNING id,status
    )
    INSERT INTO public.marketplace_seller_order_history(seller_order_id,status)
    SELECT id,status FROM cancelled_seller_orders;
  END IF;

  UPDATE public.orders SET status=p_status,updated_at=NOW()
  WHERE id=v_order.id
  RETURNING id,order_number,status,payment_status INTO v_order;

  RETURN jsonb_build_object(
    'id',v_order.id,'orderNumber',v_order.order_number,
    'status',v_order.status,'paymentStatus',v_order.payment_status
  );
END
$function$;


-- Keep seller refund transaction codes in the same global reference registry.
ALTER TABLE public.marketplace_payment_reference_registry
  DROP CONSTRAINT IF EXISTS marketplace_payment_reference_registry_source_table_check;
ALTER TABLE public.marketplace_payment_reference_registry
  ADD CONSTRAINT marketplace_payment_reference_registry_source_table_check
  CHECK (source_table IN ('orders','marketplace_listing_payments','marketplace_seller_orders','marketplace_seller_order_refunds'));

ALTER TABLE public.marketplace_seller_orders
  ADD COLUMN IF NOT EXISTS refund_reference TEXT,
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refund_note TEXT;
ALTER TABLE public.marketplace_seller_orders
  DROP CONSTRAINT IF EXISTS marketplace_seller_orders_refund_reference_check;
ALTER TABLE public.marketplace_seller_orders
  ADD CONSTRAINT marketplace_seller_orders_refund_reference_check
  CHECK (refund_reference IS NULL OR (length(BTRIM(refund_reference))>=6 AND length(refund_reference)<=120));
ALTER TABLE public.marketplace_seller_orders
  DROP CONSTRAINT IF EXISTS marketplace_seller_orders_refund_note_check;
ALTER TABLE public.marketplace_seller_orders
  ADD CONSTRAINT marketplace_seller_orders_refund_note_check
  CHECK (refund_note IS NULL OR length(refund_note)<=500);

ALTER TABLE public.marketplace_customer_order_notifications
  DROP CONSTRAINT IF EXISTS marketplace_customer_order_notifications_status_check;
ALTER TABLE public.marketplace_customer_order_notifications
  ADD CONSTRAINT marketplace_customer_order_notifications_status_check
  CHECK (status IN ('accepted','preparing','ready','delivered','cancelled','payment_paid','payment_refunded'));

CREATE OR REPLACE FUNCTION public.sync_marketplace_seller_refund_reference()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
DECLARE
  v_reference TEXT;
BEGIN
  IF TG_OP='DELETE' THEN
    DELETE FROM public.marketplace_payment_reference_registry
    WHERE source_table='marketplace_seller_order_refunds' AND source_id=OLD.id;
    RETURN OLD;
  END IF;

  v_reference:=NULLIF(UPPER(BTRIM(NEW.refund_reference)), '');
  DELETE FROM public.marketplace_payment_reference_registry
  WHERE source_table='marketplace_seller_order_refunds' AND source_id=NEW.id;

  IF v_reference IS NOT NULL THEN
    INSERT INTO public.marketplace_payment_reference_registry(normalized_reference,source_table,source_id)
    VALUES(v_reference,'marketplace_seller_order_refunds',NEW.id);
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS seller_order_refund_reference_registry ON public.marketplace_seller_orders;
CREATE TRIGGER seller_order_refund_reference_registry
AFTER INSERT OR UPDATE OF refund_reference OR DELETE ON public.marketplace_seller_orders
FOR EACH ROW EXECUTE FUNCTION public.sync_marketplace_seller_refund_reference();

-- Administrator records a seller refund only after independently confirming
-- that the seller has returned the customer's funds.
CREATE OR REPLACE FUNCTION public.marketplace_admin_refund_seller_order_payment(
  p_seller_order_id BIGINT,
  p_refund_reference TEXT,
  p_admin_note TEXT
) RETURNS JSONB
LANGUAGE plpgsql
AS $function$
DECLARE
  v_order_id BIGINT;
  v_parent_status TEXT;
  v_order marketplace_seller_orders%ROWTYPE;
BEGIN
  IF length(BTRIM(COALESCE(p_refund_reference,'')))<6 THEN
    RETURN jsonb_build_object('result','invalid_reference');
  END IF;

  SELECT order_id INTO v_order_id
  FROM marketplace_seller_orders WHERE id=p_seller_order_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','not_found'); END IF;

  SELECT status INTO v_parent_status
  FROM orders WHERE id=v_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','not_found'); END IF;

  SELECT * INTO v_order
  FROM marketplace_seller_orders WHERE id=p_seller_order_id
  FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','not_found'); END IF;
  IF v_order.payment_status='refunded' THEN
    RETURN jsonb_build_object('result','already_refunded');
  END IF;
  IF v_order.payment_status<>'paid' THEN
    RETURN jsonb_build_object('result','not_paid');
  END IF;

  UPDATE marketplace_seller_orders SET
    payment_status='refunded',
    refund_reference=UPPER(BTRIM(p_refund_reference)),
    refunded_at=NOW(),
    refund_note=NULLIF(BTRIM(p_admin_note),''),
    updated_at=NOW()
  WHERE id=p_seller_order_id
  RETURNING * INTO v_order;

  INSERT INTO marketplace_customer_order_notifications(
    order_id,seller_order_id,status,title,message
  ) VALUES (
    v_order.order_id,v_order.id,'payment_refunded','Seller payment refunded',
    'The seller refund for this order has been recorded by ShoeShop support.'
  );

  RETURN jsonb_build_object('result','updated','seller_order',jsonb_build_object(
    'id',v_order.id,'order_id',v_order.order_id,'payment_status',v_order.payment_status,
    'refund_reference',v_order.refund_reference,'refunded_at',v_order.refunded_at
  ));
END
$function$;
