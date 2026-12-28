-- Seller promotions use price_kes as the promotional selling price and
-- original_price_kes as the regular price. Promotions are active only inside
-- the configured time window; checkout always resolves the effective price.
ALTER TABLE products ADD COLUMN IF NOT EXISTS original_price_kes integer;
ALTER TABLE products ADD COLUMN IF NOT EXISTS promotion_starts_at timestamptz;
ALTER TABLE products ADD COLUMN IF NOT EXISTS promotion_ends_at timestamptz;
ALTER TABLE products ADD CONSTRAINT products_original_price_kes_check
  CHECK (original_price_kes IS NULL OR original_price_kes > price_kes);
ALTER TABLE products ADD CONSTRAINT products_promotion_period_check
  CHECK (
    (original_price_kes IS NULL AND promotion_starts_at IS NULL AND promotion_ends_at IS NULL)
    OR
    (original_price_kes IS NOT NULL AND promotion_starts_at IS NOT NULL AND promotion_ends_at IS NOT NULL AND promotion_ends_at > promotion_starts_at)
  );
CREATE OR REPLACE FUNCTION public.place_shop_order(p_customer_name text, p_phone text, p_delivery_location text, p_items jsonb, p_customer_user_id uuid, p_idempotency_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_item record; v_product record; v_variant_id bigint; v_variant_stock integer; v_existing record;
  v_order_id bigint; v_order_number text; v_subtotal bigint:=0; v_count integer:=0;
BEGIN
  IF p_idempotency_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text,0));
    SELECT id,order_number,subtotal_kes,status,payment_status,customer_user_id
      INTO v_existing FROM public.orders WHERE checkout_idempotency_key=p_idempotency_key FOR UPDATE;
    IF FOUND THEN
      IF v_existing.customer_user_id IS DISTINCT FROM p_customer_user_id THEN
        RAISE EXCEPTION 'This checkout request key has already been used.' USING ERRCODE='22023';
      END IF;
      RETURN jsonb_build_object('id',v_existing.id,'orderNumber',v_existing.order_number,
        'subtotalKes',v_existing.subtotal_kes,'status',v_existing.status,'paymentStatus',v_existing.payment_status);
    END IF;
  END IF;
  IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)<1 OR jsonb_array_length(p_items)>20 THEN
    RAISE EXCEPTION 'Your bag must contain between 1 and 20 product types.' USING ERRCODE='22023';
  END IF;
  FOR v_item IN
    SELECT slug,size,color,SUM(quantity)::integer quantity
    FROM jsonb_to_recordset(p_items) AS x(slug text,size text,color text,quantity integer)
    GROUP BY slug,size,color ORDER BY slug,size,color
  LOOP
    IF v_item.slug IS NULL OR v_item.slug='' OR v_item.quantity<1 OR v_item.quantity>10 THEN
      RAISE EXCEPTION 'One or more cart items are invalid.' USING ERRCODE='22023';
    END IF;
    SELECT id,slug,name,
      CASE WHEN original_price_kes IS NOT NULL AND promotion_starts_at<=NOW() AND promotion_ends_at>NOW()
        THEN price_kes ELSE COALESCE(original_price_kes,price_kes) END AS price_kes,
      stock_quantity,
      EXISTS(SELECT 1 FROM public.product_variants pv WHERE pv.product_id=products.id) has_variants
      INTO v_product FROM public.products WHERE slug=v_item.slug AND active=true FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'A product in your bag is no longer available. Refresh the catalogue and try again.' USING ERRCODE='P0002'; END IF;
    IF v_product.has_variants THEN
      IF NULLIF(trim(v_item.size),'') IS NULL OR NULLIF(trim(v_item.color),'') IS NULL THEN
        RAISE EXCEPTION 'Choose a size and colour for %.',v_product.name USING ERRCODE='22023';
      END IF;
      SELECT id,stock_quantity INTO v_variant_id,v_variant_stock FROM public.product_variants
        WHERE product_id=v_product.id AND size=v_item.size AND color=v_item.color FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'That size and colour combination is not available for %.',v_product.name USING ERRCODE='P0001'; END IF;
      IF v_variant_stock<v_item.quantity THEN
        RAISE EXCEPTION 'Only % unit(s) of % (% / %) are currently available.',v_variant_stock,v_product.name,v_item.size,v_item.color USING ERRCODE='P0001';
      END IF;
      UPDATE public.product_variants SET stock_quantity=stock_quantity-v_item.quantity,updated_at=now() WHERE id=v_variant_id;
    ELSE
      IF NULLIF(trim(v_item.size),'') IS NOT NULL OR NULLIF(trim(v_item.color),'') IS NOT NULL THEN
        RAISE EXCEPTION 'Refresh the catalogue before ordering this product.' USING ERRCODE='22023';
      END IF;
      v_variant_id:=NULL;
      v_variant_stock:=NULL;
      IF v_product.stock_quantity IS NOT NULL AND v_product.stock_quantity<v_item.quantity THEN
        IF v_product.stock_quantity=0 THEN RAISE EXCEPTION '% is currently out of stock.',v_product.name USING ERRCODE='P0001';
        ELSE RAISE EXCEPTION 'Only % unit(s) of % are currently available.',v_product.stock_quantity,v_product.name USING ERRCODE='P0001'; END IF;
      END IF;
      IF v_product.stock_quantity IS NOT NULL THEN
        UPDATE public.products SET stock_quantity=stock_quantity-v_item.quantity,updated_at=now() WHERE id=v_product.id;
      END IF;
    END IF;
    v_subtotal:=v_subtotal+(v_product.price_kes::bigint*v_item.quantity);
    v_count:=v_count+1;
  END LOOP;
  IF v_count<>(SELECT COUNT(*) FROM (SELECT DISTINCT slug,size,color FROM jsonb_to_recordset(p_items) AS x(slug text,size text,color text,quantity integer)) grouped) THEN
    RAISE EXCEPTION 'One or more cart items are invalid.' USING ERRCODE='22023';
  END IF;
  v_order_number:='SH-'||upper(substring(replace(gen_random_uuid()::text,'-','') from 1 for 12));
  INSERT INTO public.orders(order_number,customer_name,phone,delivery_location,subtotal_kes,status,payment_status,
    stock_reserved,stock_released,customer_user_id,checkout_idempotency_key)
  VALUES(v_order_number,p_customer_name,p_phone,p_delivery_location,v_subtotal,'pending','not_started',true,false,
    p_customer_user_id,p_idempotency_key) RETURNING id INTO v_order_id;
  FOR v_item IN
    SELECT slug,size,color,SUM(quantity)::integer quantity
    FROM jsonb_to_recordset(p_items) AS x(slug text,size text,color text,quantity integer)
    GROUP BY slug,size,color ORDER BY slug,size,color
  LOOP
    SELECT id,name,
      CASE WHEN original_price_kes IS NOT NULL AND promotion_starts_at<=NOW() AND promotion_ends_at>NOW()
        THEN price_kes ELSE COALESCE(original_price_kes,price_kes) END AS price_kes,
      stock_quantity INTO v_product FROM public.products WHERE slug=v_item.slug AND active=true;
    SELECT id INTO v_variant_id FROM public.product_variants
      WHERE product_id=v_product.id AND size=v_item.size AND color=v_item.color;
    INSERT INTO public.order_items(order_id,product_id,product_name,unit_price_kes,quantity,line_total_kes,
      reserved_stock_quantity,variant_id,variant_size,variant_color)
    VALUES(v_order_id,v_product.id,v_product.name,v_product.price_kes,v_item.quantity,
      v_product.price_kes*v_item.quantity,
      CASE WHEN v_variant_id IS NOT NULL OR v_product.stock_quantity IS NOT NULL THEN v_item.quantity ELSE 0 END,
      v_variant_id,v_item.size,v_item.color);
  END LOOP;
  RETURN jsonb_build_object('id',v_order_id,'orderNumber',v_order_number,'subtotalKes',v_subtotal,
    'status','pending','paymentStatus','not_started');
END
$function$;