ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS stock_reserved BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS stock_released BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION place_shop_order(
  p_customer_name TEXT,
  p_phone TEXT,
  p_delivery_location TEXT,
  p_items JSONB
) RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_item RECORD;
  v_product RECORD;
  v_order_id BIGINT;
  v_order_number TEXT;
  v_subtotal BIGINT := 0;
  v_count INTEGER := 0;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 20 THEN
    RAISE EXCEPTION 'Your bag must contain between 1 and 20 product types.' USING ERRCODE = '22023';
  END IF;

  -- Lock products in deterministic order and reserve finite stock before creating the order.
  FOR v_item IN
    SELECT slug, SUM(quantity)::INTEGER AS quantity
    FROM jsonb_to_recordset(p_items) AS x(slug TEXT, quantity INTEGER)
    GROUP BY slug
    ORDER BY slug
  LOOP
    IF v_item.slug IS NULL OR v_item.slug = '' OR v_item.quantity < 1 OR v_item.quantity > 10 THEN
      RAISE EXCEPTION 'One or more cart items are invalid.' USING ERRCODE = '22023';
    END IF;

    SELECT id, slug, name, price_kes, stock_quantity
      INTO v_product
      FROM products
      WHERE slug = v_item.slug AND active = TRUE
      FOR UPDATE;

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
      UPDATE products
      SET stock_quantity = stock_quantity - v_item.quantity, updated_at = NOW()
      WHERE id = v_product.id;
    END IF;

    v_subtotal := v_subtotal + (v_product.price_kes::BIGINT * v_item.quantity);
    v_count := v_count + 1;
  END LOOP;

  IF v_count <> (SELECT COUNT(DISTINCT slug) FROM jsonb_to_recordset(p_items) AS x(slug TEXT, quantity INTEGER)) THEN
    RAISE EXCEPTION 'One or more cart items are invalid.' USING ERRCODE = '22023';
  END IF;

  v_order_number := 'SH-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 12));

  INSERT INTO orders (
    order_number, customer_name, phone, delivery_location, subtotal_kes,
    status, payment_status, stock_reserved, stock_released
  ) VALUES (
    v_order_number, p_customer_name, p_phone, p_delivery_location, v_subtotal,
    'pending', 'not_started', TRUE, FALSE
  ) RETURNING id INTO v_order_id;

  FOR v_item IN
    SELECT slug, SUM(quantity)::INTEGER AS quantity
    FROM jsonb_to_recordset(p_items) AS x(slug TEXT, quantity INTEGER)
    GROUP BY slug
    ORDER BY slug
  LOOP
    SELECT id, name, price_kes INTO v_product
    FROM products WHERE slug = v_item.slug AND active = TRUE;

    INSERT INTO order_items (order_id, product_id, product_name, unit_price_kes, quantity, line_total_kes)
    VALUES (v_order_id, v_product.id, v_product.name, v_product.price_kes, v_item.quantity, v_product.price_kes * v_item.quantity);
  END LOOP;

  RETURN jsonb_build_object(
    'id', v_order_id,
    'orderNumber', v_order_number,
    'subtotalKes', v_subtotal,
    'status', 'pending',
    'paymentStatus', 'not_started'
  );
END;
$$;

CREATE OR REPLACE FUNCTION set_shop_order_status(p_order_id BIGINT, p_status TEXT)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_order RECORD;
BEGIN
  IF p_status NOT IN ('pending','confirmed','processing','ready','completed','cancelled') THEN
    RAISE EXCEPTION 'Invalid order status.' USING ERRCODE = '22023';
  END IF;

  SELECT id, order_number, status, payment_status, stock_reserved, stock_released
    INTO v_order
    FROM orders
    WHERE id = p_order_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_order.status = 'cancelled' AND p_status <> 'cancelled' THEN
    RAISE EXCEPTION 'A cancelled order cannot be reopened. Create a new order instead.' USING ERRCODE = '22023';
  END IF;

  IF p_status = 'cancelled' AND v_order.stock_reserved AND NOT v_order.stock_released THEN
    UPDATE products p
    SET stock_quantity = p.stock_quantity + oi.quantity, updated_at = NOW()
    FROM order_items oi
    WHERE oi.order_id = v_order.id
      AND oi.product_id = p.id
      AND p.stock_quantity IS NOT NULL;

    UPDATE orders SET stock_released = TRUE WHERE id = v_order.id;
  END IF;

  UPDATE orders SET status = p_status, updated_at = NOW()
  WHERE id = v_order.id
  RETURNING id, order_number, status, payment_status
  INTO v_order;

  RETURN jsonb_build_object(
    'id', v_order.id,
    'orderNumber', v_order.order_number,
    'status', v_order.status,
    'paymentStatus', v_order.payment_status
  );
END;
$$;
