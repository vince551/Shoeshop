-- Enforce seller-declared delivery coverage at checkout.
-- Empty delivery_areas means the seller has not restricted coverage.
CREATE OR REPLACE FUNCTION public.place_shop_order_with_delivery(
  p_customer_name TEXT,
  p_phone TEXT,
  p_delivery_location TEXT,
  p_items JSONB,
  p_customer_user_id UUID,
  p_idempotency_key UUID,
  p_seller_delivery JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
AS $function$
DECLARE
  v_order JSONB;
  v_order_id BIGINT;
  v_choice RECORD;
  v_settings JSONB;
  v_fee INTEGER;
  v_subtotal BIGINT;
  v_expected INTEGER;
  v_supplied INTEGER;
  v_distinct INTEGER;
  v_area_count INTEGER;
  v_area_match BOOLEAN;
BEGIN
  IF p_seller_delivery IS NULL OR jsonb_typeof(p_seller_delivery)<>'array' THEN
    RAISE EXCEPTION 'Choose delivery or collection for every independent seller.' USING ERRCODE='22023';
  END IF;

  v_order:=public.place_shop_order(p_customer_name,p_phone,p_delivery_location,p_items,p_customer_user_id,p_idempotency_key);
  v_order_id:=(v_order->>'id')::BIGINT;

  SELECT COUNT(*)::int INTO v_expected FROM public.marketplace_seller_orders WHERE order_id=v_order_id;
  SELECT COUNT(*)::int,COUNT(DISTINCT seller_id)::int INTO v_supplied,v_distinct
  FROM jsonb_to_recordset(p_seller_delivery) AS x(seller_id BIGINT,method TEXT);

  IF v_supplied<>v_expected OR v_distinct<>v_expected THEN
    RAISE EXCEPTION 'Choose one delivery arrangement for every independent seller in your bag.' USING ERRCODE='22023';
  END IF;

  FOR v_choice IN
    SELECT seller_id,method FROM jsonb_to_recordset(p_seller_delivery) AS x(seller_id BIGINT,method TEXT)
  LOOP
    IF v_choice.method IS NULL OR v_choice.method NOT IN ('seller_delivery','collection') THEN
      RAISE EXCEPTION 'Choose a valid delivery method for each seller.' USING ERRCODE='22023';
    END IF;

    SELECT COALESCE(s.delivery_settings,
      '{"delivery_enabled":true,"collection_enabled":true,"delivery_fee_kes":0,"free_delivery_from_kes":null,"delivery_areas":[],"estimated_days_min":1,"estimated_days_max":3,"collection_instructions":""}'::jsonb)
    INTO v_settings
    FROM public.marketplace_seller_orders so
    JOIN public.marketplace_sellers s ON s.id=so.seller_id
    WHERE so.order_id=v_order_id AND so.seller_id=v_choice.seller_id AND s.status='approved'
    FOR UPDATE OF so;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'A seller in your bag is no longer available. Refresh your bag and try again.' USING ERRCODE='P0002';
    END IF;

    IF v_choice.method='collection' AND COALESCE((v_settings->>'collection_enabled')::boolean,true)=false THEN
      RAISE EXCEPTION 'One seller no longer offers customer collection. Refresh checkout and choose another option.' USING ERRCODE='22023';
    END IF;
    IF v_choice.method='seller_delivery' AND COALESCE((v_settings->>'delivery_enabled')::boolean,true)=false THEN
      RAISE EXCEPTION 'One seller no longer offers delivery. Refresh checkout and choose another option.' USING ERRCODE='22023';
    END IF;

    IF v_choice.method='seller_delivery' THEN
      SELECT COUNT(*)::int INTO v_area_count
      FROM jsonb_array_elements_text(COALESCE(v_settings->'delivery_areas','[]'::jsonb)) AS area(value)
      WHERE length(trim(area.value))>0;

      IF v_area_count>0 THEN
        SELECT EXISTS(
          SELECT 1
          FROM jsonb_array_elements_text(COALESCE(v_settings->'delivery_areas','[]'::jsonb)) AS area(value)
          WHERE length(trim(area.value))>0
            AND lower(COALESCE(p_delivery_location,'')) LIKE '%'||lower(trim(area.value))||'%'
        ) INTO v_area_match;

        IF NOT v_area_match THEN
          RAISE EXCEPTION 'Your delivery location does not match this seller''s listed service areas. Choose collection or update the delivery location.' USING ERRCODE='22023';
        END IF;
      END IF;
    END IF;

    SELECT COALESCE(SUM(oi.line_total_kes),0)::bigint INTO v_subtotal
    FROM public.order_items oi
    JOIN public.products p ON p.id=oi.product_id
    WHERE oi.order_id=v_order_id AND p.seller_id=v_choice.seller_id;

    v_fee:=0;
    IF v_choice.method='seller_delivery' THEN
      v_fee:=GREATEST(0,COALESCE(NULLIF(v_settings->>'delivery_fee_kes','')::integer,0));
      IF NULLIF(v_settings->>'free_delivery_from_kes','') IS NOT NULL
         AND v_subtotal>= (v_settings->>'free_delivery_from_kes')::bigint THEN
        v_fee:=0;
      END IF;
    END IF;

    UPDATE public.marketplace_seller_orders
    SET delivery_method=v_choice.method,
        delivery_fee_kes=v_fee,
        delivery_area=CASE WHEN v_choice.method='seller_delivery' THEN p_delivery_location ELSE NULL END,
        collection_instructions=CASE WHEN v_choice.method='collection' THEN COALESCE(v_settings->>'collection_instructions','') ELSE NULL END,
        updated_at=NOW()
    WHERE order_id=v_order_id AND seller_id=v_choice.seller_id;
  END LOOP;

  RETURN v_order;
END
$function$;
