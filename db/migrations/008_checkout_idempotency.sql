-- Make customer checkout retries idempotent at the database boundary.
-- The same key can create at most one order, even across concurrent API requests.
ALTER TABLE public.orders
  ADD COLUMN checkout_idempotency_key uuid;

CREATE UNIQUE INDEX orders_checkout_idempotency_key_uidx
  ON public.orders (checkout_idempotency_key)
  WHERE checkout_idempotency_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.place_shop_order(
  p_customer_name text,
  p_phone text,
  p_delivery_location text,
  p_items jsonb,
  p_customer_user_id uuid,
  p_idempotency_key uuid
) RETURNS jsonb
LANGUAGE plpgsql
AS $function$
DECLARE
  v_item record;
  v_product record;
  v_existing record;
  v_order_id bigint;
  v_order_number text;
  v_subtotal bigint := 0;
  v_count integer := 0;
BEGIN
  IF p_idempotency_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
    SELECT id, order_number, subtotal_kes, status, payment_status, customer_user_id
    INTO v_existing
    FROM public.orders
    WHERE checkout_idempotency_key = p_idempotency_key
    FOR UPDATE;

    IF FOUND THEN
      IF v_existing.customer_user_id IS DISTINCT FROM p_customer_user_id THEN
        RAISE EXCEPTION 'This checkout request key has already been used.' USING ERRCODE = '22023';
      END IF;
      RETURN jsonb_build_object(
        'id', v_existing.id,
        'orderNumber', v_existing.order_number,
        'subtotalKes', v_existing.subtotal_kes,
        'status', v_existing.status,
        'paymentStatus', v_existing.payment_status
      );
    END IF;
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 20 THEN
    RAISE EXCEPTION 'Your bag must contain between 1 and 20 product types.' USING ERRCODE = '22023';
  END IF;

  FOR v_item IN
    SELECT slug, SUM(quantity)::integer AS quantity
    FROM jsonb_to_recordset(p_items) AS x(slug text, quantity integer)
    GROUP BY slug ORDER BY slug
  LOOP
    IF v_item.slug IS NULL OR v_item.slug = '' OR v_item.quantity < 1 OR v_item.quantity > 10 THEN
      RAISE EXCEPTION 'One or more cart items are invalid.' USING ERRCODE = '22023';
    END IF;
    SELECT id, slug, name, price_kes, stock_quantity INTO v_product
    FROM public.products WHERE slug = v_item.slug AND active = true FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A product in your bag is no longer available. Refresh the catalogue and try again.' USING ERRCODE = 'P0002';
    END IF;
    IF v_product.stock_quantity IS NOT NULL AND v_product.stock_quantity < v_item.quantity THEN
      IF v_product.stock_quantity = 0 THEN
        RAISE EXCEPTION '% is currently out of stock.', v_product.name USING ERRCODE = 'P0001';
      ELSE
        RAISE EXCEPTION 'Only % unit(s) of % are currently available.', v_product.stock_quantity, v_product.name USING ERRCODE = 'P0001';
      END IF;
    END IF;
    IF v_product.stock_quantity IS NOT NULL THEN
      UPDATE public.products SET stock_quantity = stock_quantity - v_item.quantity, updated_at = now()
      WHERE id = v_product.id;
    END IF;
    v_subtotal := v_subtotal + (v_product.price_kes::bigint * v_item.quantity);
    v_count := v_count + 1;
  END LOOP;

  IF v_count <> (
    SELECT COUNT(DISTINCT slug)
    FROM jsonb_to_recordset(p_items) AS x(slug text, quantity integer)
  ) THEN
    RAISE EXCEPTION 'One or more cart items are invalid.' USING ERRCODE = '22023';
  END IF;

  v_order_number := 'SH-' || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 12));
  INSERT INTO public.orders (
    order_number, customer_name, phone, delivery_location, subtotal_kes,
    status, payment_status, stock_reserved, stock_released,
    customer_user_id, checkout_idempotency_key
  ) VALUES (
    v_order_number, p_customer_name, p_phone, p_delivery_location, v_subtotal,
    'pending', 'not_started', true, false,
    p_customer_user_id, p_idempotency_key
  ) RETURNING id INTO v_order_id;

  FOR v_item IN
    SELECT slug, SUM(quantity)::integer AS quantity
    FROM jsonb_to_recordset(p_items) AS x(slug text, quantity integer)
    GROUP BY slug ORDER BY slug
  LOOP
    SELECT id, name, price_kes, stock_quantity INTO v_product
    FROM public.products WHERE slug = v_item.slug AND active = true;
    INSERT INTO public.order_items (
      order_id, product_id, product_name, unit_price_kes, quantity,
      line_total_kes, reserved_stock_quantity
    ) VALUES (
      v_order_id, v_product.id, v_product.name, v_product.price_kes,
      v_item.quantity, v_product.price_kes * v_item.quantity,
      CASE WHEN v_product.stock_quantity IS NULL THEN 0 ELSE v_item.quantity END
    );
  END LOOP;

  RETURN jsonb_build_object(
    'id', v_order_id, 'orderNumber', v_order_number, 'subtotalKes', v_subtotal,
    'status', 'pending', 'paymentStatus', 'not_started'
  );
END
$function$;

-- Preserve legacy callers while routing all order creation through the same implementation.
CREATE OR REPLACE FUNCTION public.place_shop_order(
  p_customer_name text, p_phone text, p_delivery_location text, p_items jsonb
) RETURNS jsonb
LANGUAGE sql
AS $function$
  SELECT public.place_shop_order(p_customer_name, p_phone, p_delivery_location, p_items, NULL::uuid, NULL::uuid);
$function$;

CREATE OR REPLACE FUNCTION public.place_shop_order(
  p_customer_name text, p_phone text, p_delivery_location text, p_items jsonb,
  p_customer_user_id uuid
) RETURNS jsonb
LANGUAGE sql
AS $function$
  SELECT public.place_shop_order(p_customer_name, p_phone, p_delivery_location, p_items, p_customer_user_id, NULL::uuid);
$function$;
