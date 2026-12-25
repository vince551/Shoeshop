-- Track the exact quantity reserved for each order item. This prevents cancellation
-- from restoring stock that was never reserved (for example, made-to-order items).
ALTER TABLE public.order_items
  ADD COLUMN reserved_stock_quantity integer NOT NULL DEFAULT 0;

ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_reserved_stock_nonnegative_check
  CHECK (reserved_stock_quantity >= 0);

CREATE OR REPLACE FUNCTION public.place_shop_order(
  p_customer_name text, p_phone text, p_delivery_location text, p_items jsonb
) RETURNS jsonb
LANGUAGE plpgsql AS $function$
DECLARE
  v_item record; v_product record; v_order_id bigint; v_order_number text;
  v_subtotal bigint := 0; v_count integer := 0;
BEGIN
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
  IF v_count <> (SELECT COUNT(DISTINCT slug) FROM jsonb_to_recordset(p_items) AS x(slug text, quantity integer)) THEN
    RAISE EXCEPTION 'One or more cart items are invalid.' USING ERRCODE = '22023';
  END IF;
  v_order_number := 'SH-' || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 12));
  INSERT INTO public.orders (
    order_number, customer_name, phone, delivery_location, subtotal_kes,
    status, payment_status, stock_reserved, stock_released
  ) VALUES (v_order_number, p_customer_name, p_phone, p_delivery_location, v_subtotal, 'pending', 'not_started', true, false)
  RETURNING id INTO v_order_id;
  FOR v_item IN
    SELECT slug, SUM(quantity)::integer AS quantity
    FROM jsonb_to_recordset(p_items) AS x(slug text, quantity integer)
    GROUP BY slug ORDER BY slug
  LOOP
    SELECT id, name, price_kes, stock_quantity INTO v_product
    FROM public.products WHERE slug = v_item.slug AND active = true;
    INSERT INTO public.order_items (
      order_id, product_id, product_name, unit_price_kes, quantity, line_total_kes, reserved_stock_quantity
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

CREATE OR REPLACE FUNCTION public.set_shop_order_status(p_order_id bigint, p_status text)
RETURNS jsonb LANGUAGE plpgsql AS $function$
DECLARE v_order record; v_current_rank integer; v_next_rank integer;
BEGIN
  IF p_status NOT IN ('pending','confirmed','processing','ready','completed','cancelled') THEN
    RAISE EXCEPTION 'Invalid order status.' USING ERRCODE = '22023';
  END IF;
  SELECT id, order_number, status, payment_status, stock_reserved, stock_released
  INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v_order.status = 'cancelled' AND p_status <> 'cancelled' THEN
    RAISE EXCEPTION 'A cancelled order cannot be reopened. Create a new order instead.' USING ERRCODE = '22023';
  END IF;
  IF v_order.status = 'completed' AND p_status <> 'completed' THEN
    RAISE EXCEPTION 'A completed order is final and cannot be changed.' USING ERRCODE = '22023';
  END IF;
  IF p_status = 'cancelled' AND v_order.payment_status = 'paid' THEN
    RAISE EXCEPTION 'Record the payment refund before cancelling this paid order.' USING ERRCODE = '22023';
  END IF;
  v_current_rank := CASE v_order.status WHEN 'pending' THEN 1 WHEN 'confirmed' THEN 2 WHEN 'processing' THEN 3 WHEN 'ready' THEN 4 WHEN 'completed' THEN 5 ELSE 0 END;
  v_next_rank := CASE p_status WHEN 'pending' THEN 1 WHEN 'confirmed' THEN 2 WHEN 'processing' THEN 3 WHEN 'ready' THEN 4 WHEN 'completed' THEN 5 ELSE 0 END;
  IF p_status <> 'cancelled' AND v_next_rank < v_current_rank THEN
    RAISE EXCEPTION 'Order progress cannot move backwards.' USING ERRCODE = '22023';
  END IF;
  IF p_status = 'completed' AND (v_order.status <> 'ready' OR v_order.payment_status <> 'paid') THEN
    RAISE EXCEPTION 'An order can only be completed after it is ready and payment is recorded as paid.' USING ERRCODE = '22023';
  END IF;
  IF p_status = 'cancelled' AND v_order.stock_reserved AND NOT v_order.stock_released THEN
    UPDATE public.products p
    SET stock_quantity = p.stock_quantity + oi.reserved_stock_quantity, updated_at = now()
    FROM public.order_items oi
    WHERE oi.order_id = v_order.id AND oi.product_id = p.id
      AND p.stock_quantity IS NOT NULL AND oi.reserved_stock_quantity > 0;
    UPDATE public.orders SET stock_released = true WHERE id = v_order.id;
  END IF;
  UPDATE public.orders SET status = p_status, updated_at = now()
  WHERE id = v_order.id
  RETURNING id, order_number, status, payment_status INTO v_order;
  RETURN jsonb_build_object('id', v_order.id, 'orderNumber', v_order.order_number,
    'status', v_order.status, 'paymentStatus', v_order.payment_status);
END
$function$;
