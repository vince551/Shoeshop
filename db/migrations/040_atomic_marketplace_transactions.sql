-- Atomic marketplace operations: listing credits, subscription verification and seller payouts.
-- All multi-row business transitions run inside one PostgreSQL transaction.

CREATE OR REPLACE FUNCTION public.marketplace_update_seller_order_status(
  p_seller_id BIGINT,
  p_seller_order_id BIGINT,
  p_new_status TEXT
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE v_order marketplace_seller_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM marketplace_seller_orders
  WHERE id=p_seller_order_id AND seller_id=p_seller_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','not_found'); END IF;
  IF NOT (
    (v_order.status='pending' AND p_new_status IN ('accepted','cancelled')) OR
    (v_order.status='accepted' AND p_new_status IN ('preparing','cancelled')) OR
    (v_order.status='preparing' AND p_new_status IN ('ready','cancelled')) OR
    (v_order.status='ready' AND p_new_status IN ('delivered','cancelled'))
  ) THEN RETURN jsonb_build_object('result','invalid_transition'); END IF;
  UPDATE marketplace_seller_orders SET status=p_new_status,updated_at=NOW()
  WHERE id=p_seller_order_id RETURNING * INTO v_order;
  INSERT INTO marketplace_seller_order_history(seller_order_id,status)
  VALUES(v_order.id,v_order.status);
  RETURN jsonb_build_object('result','updated','seller_order',
    jsonb_build_object('id',v_order.id,'order_id',v_order.order_id,'status',v_order.status));
END $$;

CREATE OR REPLACE FUNCTION public.marketplace_create_seller_product(
  p_seller_id BIGINT,p_payment_id BIGINT,p_name TEXT,p_category TEXT,p_description TEXT,
  p_price INTEGER,p_original_price INTEGER,p_promotion_starts_at TIMESTAMPTZ,
  p_promotion_ends_at TIMESTAMPTZ,p_tag TEXT,p_tone TEXT,p_image_url TEXT,
  p_stock_quantity INTEGER,p_slug TEXT,p_plan_type TEXT,p_listing_fee INTEGER
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_payment marketplace_listing_payments%ROWTYPE;
  v_package marketplace_listing_packages%ROWTYPE;
  v_product products%ROWTYPE;
  v_listing_fee INTEGER;
BEGIN
  PERFORM 1 FROM marketplace_sellers WHERE id=p_seller_id AND status='approved' FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','seller_unavailable'); END IF;
  IF p_plan_type='one_time' THEN
    IF p_payment_id IS NULL THEN RETURN jsonb_build_object('result','payment_required'); END IF;
    SELECT * INTO v_payment FROM marketplace_listing_payments
    WHERE id=p_payment_id AND seller_id=p_seller_id FOR UPDATE;
    IF NOT FOUND OR v_payment.payment_status<>'paid' THEN
      RETURN jsonb_build_object('result','payment_invalid');
    END IF;
    SELECT * INTO v_package FROM marketplace_listing_packages WHERE code=v_payment.package_code;
    IF NOT FOUND OR v_package.billing_type<>'one_time' THEN
      RETURN jsonb_build_object('result','payment_invalid');
    END IF;
    IF cardinality(v_payment.product_ids)>=v_package.product_limit THEN
      RETURN jsonb_build_object('result','credit_used');
    END IF;
    v_listing_fee:=v_payment.amount_kes;
  ELSIF p_plan_type='subscription' THEN
    IF NOT EXISTS(SELECT 1 FROM marketplace_seller_subscriptions
      WHERE seller_id=p_seller_id AND status='active' AND expires_at>NOW()) THEN
      RETURN jsonb_build_object('result','subscription_expired');
    END IF;
    v_listing_fee:=0;
  ELSE
    RETURN jsonb_build_object('result','invalid_plan');
  END IF;

  INSERT INTO products(slug,name,category,description,price_kes,original_price_kes,
    promotion_starts_at,promotion_ends_at,tag,tone,image_url,stock_quantity,active,
    seller_id,listing_status,listing_fee_kes,listing_payment_status,listing_plan_type)
  VALUES(p_slug,p_name,p_category,p_description,p_price,p_original_price,
    p_promotion_starts_at,p_promotion_ends_at,p_tag,p_tone,p_image_url,p_stock_quantity,
    FALSE,p_seller_id,'pending_review',v_listing_fee,'paid',p_plan_type)
  RETURNING * INTO v_product;

  IF p_plan_type='one_time' THEN
    UPDATE marketplace_listing_payments
    SET product_ids=array_append(product_ids,v_product.id)
    WHERE id=v_payment.id;
  END IF;
  RETURN jsonb_build_object('result','created','product',jsonb_build_object(
    'id',v_product.id,'slug',v_product.slug,'name',v_product.name,
    'category',v_product.category,'price_kes',v_product.price_kes,
    'original_price_kes',v_product.original_price_kes,
    'promotion_starts_at',v_product.promotion_starts_at,
    'promotion_ends_at',v_product.promotion_ends_at,
    'listing_status',v_product.listing_status));
END $$;

CREATE OR REPLACE FUNCTION public.marketplace_request_seller_payout(
  p_seller_id BIGINT,p_amount_kes INTEGER,p_phone TEXT
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE v_available INTEGER; v_pending INTEGER; v_request marketplace_payout_requests%ROWTYPE;
BEGIN
  PERFORM 1 FROM marketplace_sellers WHERE id=p_seller_id AND status='approved' FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','seller_unavailable'); END IF;
  SELECT COALESCE(SUM(seller_amount_kes),0)::INTEGER INTO v_available
  FROM marketplace_commission_ledger WHERE seller_id=p_seller_id AND payout_status='eligible';
  SELECT COALESCE(SUM(amount_kes),0)::INTEGER INTO v_pending
  FROM marketplace_payout_requests WHERE seller_id=p_seller_id AND status IN ('pending','approved');
  IF v_pending>0 THEN RETURN jsonb_build_object('result','pending_exists'); END IF;
  IF v_available<1 OR p_amount_kes<>v_available THEN
    RETURN jsonb_build_object('result','balance_changed','available',v_available);
  END IF;
  INSERT INTO marketplace_payout_requests(seller_id,amount_kes,phone)
  VALUES(p_seller_id,p_amount_kes,p_phone) RETURNING * INTO v_request;
  UPDATE marketplace_commission_ledger SET payout_status='requested',payout_requested_at=NOW()
  WHERE seller_id=p_seller_id AND payout_status='eligible';
  RETURN jsonb_build_object('result','created','request',jsonb_build_object(
    'id',v_request.id,'amount_kes',v_request.amount_kes,'phone',v_request.phone,
    'status',v_request.status,'created_at',v_request.created_at));
END $$;

CREATE OR REPLACE FUNCTION public.marketplace_decide_seller_payout(
  p_payout_id BIGINT,p_new_status TEXT,p_reference TEXT,p_note TEXT
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_seller_id BIGINT;
  v_request marketplace_payout_requests%ROWTYPE;
  v_reserved INTEGER;
BEGIN
  SELECT seller_id INTO v_seller_id FROM marketplace_payout_requests WHERE id=p_payout_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','not_found'); END IF;
  PERFORM 1 FROM marketplace_sellers WHERE id=v_seller_id FOR UPDATE;
  SELECT * INTO v_request FROM marketplace_payout_requests WHERE id=p_payout_id FOR UPDATE;
  IF v_request.status='paid' THEN RETURN jsonb_build_object('result','already_paid'); END IF;
  IF v_request.status='rejected' AND p_new_status<>'rejected' THEN
    RETURN jsonb_build_object('result','rejected_final');
  END IF;
  IF p_new_status='paid' AND length(COALESCE(p_reference,''))<4 THEN
    RETURN jsonb_build_object('result','reference_required');
  END IF;
  IF p_new_status='paid' THEN
    SELECT COALESCE(SUM(seller_amount_kes),0)::INTEGER INTO v_reserved
    FROM marketplace_commission_ledger
    WHERE seller_id=v_seller_id AND payout_status='requested';
    IF v_reserved<>v_request.amount_kes THEN
      RETURN jsonb_build_object('result','balance_mismatch','reserved',v_reserved);
    END IF;
    UPDATE marketplace_commission_ledger SET payout_status='paid',
      payout_paid_at=NOW(),payout_reference=p_reference
    WHERE seller_id=v_seller_id AND payout_status='requested';
  ELSIF p_new_status='rejected' THEN
    UPDATE marketplace_commission_ledger SET payout_status='eligible'
    WHERE seller_id=v_seller_id AND payout_status='requested';
  END IF;
  UPDATE marketplace_payout_requests SET status=p_new_status,
    payment_reference=NULLIF(p_reference,''),admin_note=p_note,updated_at=NOW()
  WHERE id=p_payout_id RETURNING * INTO v_request;
  RETURN jsonb_build_object('result','updated','request',jsonb_build_object(
    'id',v_request.id,'seller_id',v_request.seller_id,'amount_kes',v_request.amount_kes,
    'status',v_request.status,'payment_reference',v_request.payment_reference));
END $$;

CREATE OR REPLACE FUNCTION public.marketplace_verify_listing_payment(
  p_payment_id BIGINT,p_new_status TEXT,p_admin_note TEXT
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_seller_id BIGINT;
  v_payment marketplace_listing_payments%ROWTYPE;
  v_package marketplace_listing_packages%ROWTYPE;
  v_starts_at TIMESTAMPTZ;
  v_duration INTEGER;
BEGIN
  SELECT seller_id INTO v_seller_id FROM marketplace_listing_payments WHERE id=p_payment_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result','not_found'); END IF;
  PERFORM 1 FROM marketplace_sellers WHERE id=v_seller_id FOR UPDATE;
  SELECT * INTO v_payment FROM marketplace_listing_payments WHERE id=p_payment_id FOR UPDATE;
  IF v_payment.payment_status='paid' THEN RETURN jsonb_build_object('result','already_verified'); END IF;
  IF v_payment.payment_status NOT IN ('pending','failed')
     OR v_payment.payment_reference IS NULL THEN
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
    INSERT INTO marketplace_seller_subscriptions(seller_id,payment_id,plan_code,amount_kes,started_at,expires_at)
    VALUES(v_seller_id,v_payment.id,v_payment.package_code,v_payment.amount_kes,
      v_starts_at,v_starts_at+(v_duration*INTERVAL '1 day'));
    UPDATE products SET active=TRUE WHERE seller_id=v_seller_id
      AND listing_plan_type='subscription' AND listing_status='approved';
  END IF;
  UPDATE marketplace_listing_payments SET payment_status=p_new_status,
    verified_by_admin=TRUE,verified_at=NOW(),admin_note=p_admin_note
  WHERE id=p_payment_id RETURNING * INTO v_payment;
  RETURN jsonb_build_object('result','updated','payment',jsonb_build_object(
    'id',v_payment.id,'seller_id',v_payment.seller_id,'package_code',v_payment.package_code,
    'amount_kes',v_payment.amount_kes,'payment_status',v_payment.payment_status));
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS marketplace_payout_one_active_per_seller_uidx
ON marketplace_payout_requests(seller_id) WHERE status IN ('pending','approved');
