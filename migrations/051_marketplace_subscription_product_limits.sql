-- Enforce subscription product allowances at the database boundary.
-- Existing live listings are not changed by this migration; limits apply to new listings.
UPDATE marketplace_listing_packages SET product_limit=10 WHERE code='weekly' AND billing_type='subscription';
UPDATE marketplace_listing_packages SET product_limit=30 WHERE code='monthly' AND billing_type='subscription';
UPDATE marketplace_listing_packages SET product_limit=100 WHERE code='yearly' AND billing_type='subscription';
UPDATE marketplace_listing_packages SET product_limit=1 WHERE code='per_product' AND billing_type='one_time';

CREATE OR REPLACE FUNCTION public.marketplace_create_seller_product(
  p_seller_id bigint, p_payment_id bigint, p_name text, p_category text,
  p_description text, p_price integer, p_original_price integer,
  p_promotion_starts_at timestamp with time zone, p_promotion_ends_at timestamp with time zone,
  p_tag text, p_tone text, p_image_url text, p_stock_quantity integer,
  p_slug text, p_plan_type text, p_listing_fee integer
) RETURNS jsonb
LANGUAGE plpgsql
AS $function$
DECLARE
  v_payment marketplace_listing_payments%ROWTYPE;
  v_package marketplace_listing_packages%ROWTYPE;
  v_product products%ROWTYPE;
  v_listing_fee INTEGER;
  v_reserved_slots INTEGER;
BEGIN
  -- Serialise seller product creation so concurrent requests cannot exceed a plan.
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
    SELECT pkg.* INTO v_package
      FROM marketplace_seller_subscriptions ss
      JOIN marketplace_listing_packages pkg ON pkg.code=ss.plan_code
      WHERE ss.seller_id=p_seller_id AND ss.status='active' AND ss.expires_at>NOW()
      ORDER BY ss.expires_at DESC LIMIT 1;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('result','subscription_expired');
    END IF;
    SELECT COUNT(*)::integer INTO v_reserved_slots
      FROM products
      WHERE seller_id=p_seller_id AND listing_status IN ('approved','pending_review');
    IF v_reserved_slots>=v_package.product_limit THEN
      RETURN jsonb_build_object('result','product_limit_reached',
        'product_limit',v_package.product_limit,'used_slots',v_reserved_slots);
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
END
$function$;
