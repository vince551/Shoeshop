-- Product size/colour variants with independent inventory and exact order reservations.
CREATE TABLE public.product_variants (
  id bigserial PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  size text NOT NULL CHECK (length(trim(size)) BETWEEN 1 AND 20),
  color text NOT NULL CHECK (length(trim(color)) BETWEEN 1 AND 40),
  color_hex text NOT NULL DEFAULT '#8B735B' CHECK (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  stock_quantity integer NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(product_id, size, color)
);
CREATE INDEX product_variants_product_idx ON public.product_variants(product_id);
ALTER TABLE public.order_items
  ADD COLUMN variant_id bigint REFERENCES public.product_variants(id) ON DELETE SET NULL,
  ADD COLUMN variant_size text,
  ADD COLUMN variant_color text;

-- Replaces the complete variant list atomically for one product.
CREATE OR REPLACE FUNCTION public.save_product_variants(p_product_id bigint, p_variants jsonb)
RETURNS void LANGUAGE plpgsql AS $function$
DECLARE v record;
BEGIN
  PERFORM 1 FROM public.products WHERE id=p_product_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Product not found.' USING ERRCODE='P0002'; END IF;
  IF jsonb_typeof(p_variants) <> 'array' OR jsonb_array_length(p_variants) > 100 THEN
    RAISE EXCEPTION 'Invalid product variants.' USING ERRCODE='22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_variants) AS x(size text,color text,color_hex text,stock_quantity integer)
    GROUP BY lower(trim(size)),lower(trim(color)) HAVING count(*)>1
  ) THEN
    RAISE EXCEPTION 'Each size and colour combination can only be entered once.' USING ERRCODE='22023';
  END IF;
  -- A variant with a live reservation cannot be removed, but matching rows keep their IDs.
  IF EXISTS (
    SELECT 1 FROM public.order_items oi
    JOIN public.product_variants pv ON pv.id=oi.variant_id
    JOIN public.orders o ON o.id=oi.order_id
    WHERE pv.product_id=p_product_id AND oi.reserved_stock_quantity>0
      AND o.status NOT IN ('cancelled','completed')
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_variants) AS x(size text,color text,color_hex text,stock_quantity integer)
        WHERE trim(x.size)=pv.size AND trim(x.color)=pv.color
      )
  ) THEN
    RAISE EXCEPTION 'A size and colour option with an active order cannot be removed. Complete or cancel the order first.' USING ERRCODE='22023';
  END IF;
  DELETE FROM public.product_variants pv
  WHERE pv.product_id=p_product_id
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_to_recordset(p_variants) AS x(size text,color text,color_hex text,stock_quantity integer)
      WHERE trim(x.size)=pv.size AND trim(x.color)=pv.color
    );
  FOR v IN SELECT * FROM jsonb_to_recordset(p_variants)
    AS x(size text,color text,color_hex text,stock_quantity integer)
  LOOP
    IF v.size IS NULL OR length(trim(v.size))=0 OR length(v.size)>20
      OR v.color IS NULL OR length(trim(v.color))=0 OR length(v.color)>40
      OR v.color_hex !~ '^#[0-9A-Fa-f]{6}$'
      OR v.stock_quantity IS NULL OR v.stock_quantity<0 THEN
      RAISE EXCEPTION 'Each variant needs a size, colour, valid hex swatch and non-negative stock.' USING ERRCODE='22023';
    END IF;
    INSERT INTO public.product_variants(product_id,size,color,color_hex,stock_quantity)
    VALUES(p_product_id,trim(v.size),trim(v.color),upper(v.color_hex),v.stock_quantity)
    ON CONFLICT(product_id,size,color) DO UPDATE SET color_hex=EXCLUDED.color_hex,
      stock_quantity=EXCLUDED.stock_quantity,updated_at=now();
  END LOOP;
END
$function$;

CREATE OR REPLACE FUNCTION public.place_shop_order(
  p_customer_name text,p_phone text,p_delivery_location text,p_items jsonb,
  p_customer_user_id uuid,p_idempotency_key uuid
) RETURNS jsonb LANGUAGE plpgsql AS $function$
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
    SELECT id,slug,name,price_kes,stock_quantity,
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
    SELECT id,name,price_kes,stock_quantity INTO v_product FROM public.products WHERE slug=v_item.slug AND active=true;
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

CREATE OR REPLACE FUNCTION public.set_shop_order_status(p_order_id bigint,p_status text)
RETURNS jsonb LANGUAGE plpgsql AS $function$
DECLARE v_order record; v_current_rank integer; v_next_rank integer;
BEGIN
  IF p_status NOT IN ('pending','confirmed','processing','ready','completed','cancelled') THEN
    RAISE EXCEPTION 'Invalid order status.' USING ERRCODE='22023';
  END IF;
  SELECT id,order_number,status,payment_status,stock_reserved,stock_released
    INTO v_order FROM public.orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v_order.status='cancelled' AND p_status<>'cancelled' THEN RAISE EXCEPTION 'A cancelled order cannot be reopened. Create a new order instead.' USING ERRCODE='22023'; END IF;
  IF v_order.status='completed' AND p_status<>'completed' THEN RAISE EXCEPTION 'A completed order is final and cannot be changed.' USING ERRCODE='22023'; END IF;
  IF p_status='cancelled' AND v_order.payment_status='paid' THEN RAISE EXCEPTION 'Record the payment refund before cancelling this paid order.' USING ERRCODE='22023'; END IF;
  v_current_rank:=CASE v_order.status WHEN 'pending' THEN 1 WHEN 'confirmed' THEN 2 WHEN 'processing' THEN 3 WHEN 'ready' THEN 4 WHEN 'completed' THEN 5 ELSE 0 END;
  v_next_rank:=CASE p_status WHEN 'pending' THEN 1 WHEN 'confirmed' THEN 2 WHEN 'processing' THEN 3 WHEN 'ready' THEN 4 WHEN 'completed' THEN 5 ELSE 0 END;
  IF p_status<>'cancelled' AND v_next_rank<v_current_rank THEN RAISE EXCEPTION 'Order progress cannot move backwards.' USING ERRCODE='22023'; END IF;
  IF p_status='completed' AND (v_order.status<>'ready' OR v_order.payment_status<>'paid') THEN
    RAISE EXCEPTION 'An order can only be completed after it is ready and payment is recorded as paid.' USING ERRCODE='22023';
  END IF;
  IF p_status='cancelled' AND v_order.stock_reserved AND NOT v_order.stock_released THEN
    UPDATE public.product_variants pv SET stock_quantity=pv.stock_quantity+oi.reserved_stock_quantity,updated_at=now()
      FROM public.order_items oi WHERE oi.order_id=v_order.id AND oi.variant_id=pv.id AND oi.reserved_stock_quantity>0;
    UPDATE public.products p SET stock_quantity=p.stock_quantity+oi.reserved_stock_quantity,updated_at=now()
      FROM public.order_items oi WHERE oi.order_id=v_order.id AND oi.product_id=p.id AND oi.variant_id IS NULL
        AND p.stock_quantity IS NOT NULL AND oi.reserved_stock_quantity>0;
    UPDATE public.orders SET stock_released=true WHERE id=v_order.id;
  END IF;
  UPDATE public.orders SET status=p_status,updated_at=now() WHERE id=v_order.id
    RETURNING id,order_number,status,payment_status INTO v_order;
  RETURN jsonb_build_object('id',v_order.id,'orderNumber',v_order.order_number,'status',v_order.status,'paymentStatus',v_order.payment_status);
END
$function$;

-- Keep the legacy function signatures available to existing integrations.
CREATE OR REPLACE FUNCTION public.place_shop_order(p_customer_name text,p_phone text,p_delivery_location text,p_items jsonb)
RETURNS jsonb LANGUAGE sql AS $function$
  SELECT public.place_shop_order(p_customer_name,p_phone,p_delivery_location,p_items,NULL::uuid,NULL::uuid);
$function$;
CREATE OR REPLACE FUNCTION public.place_shop_order(p_customer_name text,p_phone text,p_delivery_location text,p_items jsonb,p_customer_user_id uuid)
RETURNS jsonb LANGUAGE sql AS $function$
  SELECT public.place_shop_order(p_customer_name,p_phone,p_delivery_location,p_items,p_customer_user_id,NULL::uuid);
$function$;
