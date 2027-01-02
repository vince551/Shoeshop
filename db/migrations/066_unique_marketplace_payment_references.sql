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
SELECT UPPER(BTRIM(payment_reference)),'orders',id
FROM public.orders WHERE NULLIF(BTRIM(payment_reference),'') IS NOT NULL
UNION ALL
SELECT UPPER(BTRIM(payment_reference)),'marketplace_listing_payments',id
FROM public.marketplace_listing_payments WHERE NULLIF(BTRIM(payment_reference),'') IS NOT NULL
UNION ALL
SELECT UPPER(BTRIM(payment_reference)),'marketplace_seller_orders',id
FROM public.marketplace_seller_orders WHERE NULLIF(BTRIM(payment_reference),'') IS NOT NULL
ON CONFLICT (normalized_reference) DO NOTHING;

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
  IF p_payment_status='paid' AND p_payment_method NOT IN ('cash','bank_transfer','mpesa_manual') THEN
    RAISE EXCEPTION 'Select a confirmed payment method before recording payment as paid.' USING ERRCODE='22023';
  END IF;
  IF length(COALESCE(p_payment_reference,''))>120 OR length(COALESCE(p_payment_note,''))>500 THEN
    RAISE EXCEPTION 'Payment reference or note is too long.' USING ERRCODE='22023';
  END IF;

  SELECT id,order_number,status,payment_status,payment_method,payment_reference,payment_recorded_at,payment_note
  INTO v_order FROM public.orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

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
  IF v_order.payment_status='paid' AND p_payment_status NOT IN ('paid','refunded') THEN
    RAISE EXCEPTION 'A paid order can only remain paid or be marked refunded.' USING ERRCODE='22023';
  END IF;
  IF p_payment_status='refunded' AND v_order.payment_status<>'paid' THEN
    RAISE EXCEPTION 'Only a paid order can be marked as refunded.' USING ERRCODE='22023';
  END IF;

  UPDATE public.orders SET
    payment_status=p_payment_status,
    payment_method=COALESCE(p_payment_method,payment_method),
    payment_reference=CASE WHEN p_payment_status='paid' THEN NULLIF(BTRIM(p_payment_reference),'') ELSE payment_reference END,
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
