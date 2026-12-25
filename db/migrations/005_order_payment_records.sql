ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS payment_recorded_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_note text;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_reference_length_check
  CHECK (payment_reference IS NULL OR length(payment_reference) <= 120);

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_note_length_check
  CHECK (payment_note IS NULL OR length(payment_note) <= 500);


CREATE OR REPLACE FUNCTION public.set_shop_order_status(p_order_id bigint, p_status text)
RETURNS jsonb
LANGUAGE plpgsql
AS $function$
DECLARE v_order RECORD;
BEGIN
 IF p_status NOT IN ('pending','confirmed','processing','ready','completed','cancelled') THEN
  RAISE EXCEPTION 'Invalid order status.' USING ERRCODE = '22023';
 END IF;
 SELECT id,order_number,status,payment_status,stock_reserved,stock_released
 INTO v_order FROM orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF v_order.status='cancelled' AND p_status<>'cancelled' THEN
  RAISE EXCEPTION 'A cancelled order cannot be reopened. Create a new order instead.' USING ERRCODE = '22023';
 END IF;
 IF p_status='completed' AND (v_order.status<>'ready' OR v_order.payment_status<>'paid') THEN
  RAISE EXCEPTION 'An order can only be completed after it is ready and payment is recorded as paid.' USING ERRCODE = '22023';
 END IF;
 IF p_status='cancelled' AND v_order.stock_reserved AND NOT v_order.stock_released THEN
  UPDATE products p SET stock_quantity=p.stock_quantity+oi.quantity,updated_at=NOW()
  FROM order_items oi
  WHERE oi.order_id=v_order.id AND oi.product_id=p.id AND p.stock_quantity IS NOT NULL;
  UPDATE orders SET stock_released=TRUE WHERE id=v_order.id;
 END IF;
 UPDATE orders SET status=p_status,updated_at=NOW()
 WHERE id=v_order.id
 RETURNING id,order_number,status,payment_status INTO v_order;
 RETURN jsonb_build_object('id',v_order.id,'orderNumber',v_order.order_number,'status',v_order.status,'paymentStatus',v_order.payment_status);
END
$function$;

CREATE OR REPLACE FUNCTION public.set_shop_order_payment(
 p_order_id bigint,p_payment_status text,p_payment_method text DEFAULT NULL,
 p_payment_reference text DEFAULT NULL,p_payment_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
AS $function$
DECLARE v_order RECORD;
BEGIN
 IF p_payment_status NOT IN ('not_started','pending','paid','failed','cancelled','refunded') THEN
  RAISE EXCEPTION 'Invalid payment status.' USING ERRCODE = '22023';
 END IF;
 IF p_payment_method IS NOT NULL AND p_payment_method NOT IN ('manual_later','cash','bank_transfer','mpesa_manual') THEN
  RAISE EXCEPTION 'Invalid payment method.' USING ERRCODE = '22023';
 END IF;
 IF p_payment_status='paid' AND p_payment_method NOT IN ('cash','bank_transfer','mpesa_manual') THEN
  RAISE EXCEPTION 'Select a confirmed payment method before recording payment as paid.' USING ERRCODE = '22023';
 END IF;
 IF length(COALESCE(p_payment_reference,''))>120 OR length(COALESCE(p_payment_note,''))>500 THEN
  RAISE EXCEPTION 'Payment reference or note is too long.' USING ERRCODE = '22023';
 END IF;
 SELECT id,order_number,status,payment_status,payment_method,payment_reference,payment_recorded_at,payment_note
 INTO v_order FROM orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF v_order.status='cancelled' THEN
  RAISE EXCEPTION 'Payment cannot be changed for a cancelled order.' USING ERRCODE = '22023';
 END IF;
 IF v_order.payment_status='refunded' THEN
  RAISE EXCEPTION 'A refunded payment is final and cannot be changed.' USING ERRCODE = '22023';
 END IF;
 IF v_order.payment_status='paid' AND p_payment_status NOT IN ('paid','refunded') THEN
  RAISE EXCEPTION 'A paid order can only remain paid or be marked refunded.' USING ERRCODE = '22023';
 END IF;
 IF p_payment_status='refunded' AND v_order.payment_status<>'paid' THEN
  RAISE EXCEPTION 'Only a paid order can be marked as refunded.' USING ERRCODE = '22023';
 END IF;
 UPDATE orders SET payment_status=p_payment_status,
  payment_method=COALESCE(p_payment_method,payment_method),
  payment_reference=CASE WHEN p_payment_status='paid' THEN NULLIF(BTRIM(p_payment_reference),'') ELSE payment_reference END,
  payment_recorded_at=CASE WHEN p_payment_status='paid' THEN COALESCE(payment_recorded_at,NOW()) ELSE payment_recorded_at END,
  payment_note=CASE WHEN p_payment_status='paid' THEN NULLIF(BTRIM(p_payment_note),'') ELSE payment_note END,
  updated_at=NOW()
 WHERE id=p_order_id
 RETURNING id,order_number,status,payment_status,payment_method,payment_reference,payment_recorded_at,payment_note
 INTO v_order;
 RETURN jsonb_build_object('id',v_order.id,'orderNumber',v_order.order_number,
  'status',v_order.status,'paymentStatus',v_order.payment_status,
  'paymentMethod',v_order.payment_method,'paymentReference',v_order.payment_reference,
  'paymentRecordedAt',v_order.payment_recorded_at,'paymentNote',v_order.payment_note);
END
$function$;


-- Final order-state guardrails: monotonic progress, completed is terminal,
-- paid orders must be refunded before cancellation, and stock is released once.
CREATE OR REPLACE FUNCTION public.set_shop_order_status(p_order_id bigint, p_status text)
RETURNS jsonb
LANGUAGE plpgsql
AS $function$
DECLARE v_order RECORD; v_current_rank integer; v_next_rank integer;
BEGIN
 IF p_status NOT IN ('pending','confirmed','processing','ready','completed','cancelled') THEN
  RAISE EXCEPTION 'Invalid order status.' USING ERRCODE = '22023';
 END IF;
 SELECT id,order_number,status,payment_status,stock_reserved,stock_released
 INTO v_order FROM orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF v_order.status='cancelled' AND p_status<>'cancelled' THEN
  RAISE EXCEPTION 'A cancelled order cannot be reopened. Create a new order instead.' USING ERRCODE = '22023';
 END IF;
 IF v_order.status='completed' AND p_status<>'completed' THEN
  RAISE EXCEPTION 'A completed order is final and cannot be changed.' USING ERRCODE = '22023';
 END IF;
 IF p_status='cancelled' AND v_order.payment_status='paid' THEN
  RAISE EXCEPTION 'Record the payment refund before cancelling this paid order.' USING ERRCODE = '22023';
 END IF;
 v_current_rank := CASE v_order.status WHEN 'pending' THEN 1 WHEN 'confirmed' THEN 2 WHEN 'processing' THEN 3 WHEN 'ready' THEN 4 WHEN 'completed' THEN 5 ELSE 0 END;
 v_next_rank := CASE p_status WHEN 'pending' THEN 1 WHEN 'confirmed' THEN 2 WHEN 'processing' THEN 3 WHEN 'ready' THEN 4 WHEN 'completed' THEN 5 ELSE 0 END;
 IF p_status<>'cancelled' AND v_next_rank<v_current_rank THEN
  RAISE EXCEPTION 'Order progress cannot move backwards.' USING ERRCODE = '22023';
 END IF;
 IF p_status='completed' AND (v_order.status<>'ready' OR v_order.payment_status<>'paid') THEN
  RAISE EXCEPTION 'An order can only be completed after it is ready and payment is recorded as paid.' USING ERRCODE = '22023';
 END IF;
 IF p_status='cancelled' AND v_order.stock_reserved AND NOT v_order.stock_released THEN
  UPDATE products p SET stock_quantity=p.stock_quantity+oi.quantity,updated_at=NOW()
  FROM order_items oi WHERE oi.order_id=v_order.id AND oi.product_id=p.id AND p.stock_quantity IS NOT NULL;
  UPDATE orders SET stock_released=TRUE WHERE id=v_order.id;
 END IF;
 UPDATE orders SET status=p_status,updated_at=NOW() WHERE id=v_order.id
 RETURNING id,order_number,status,payment_status INTO v_order;
 RETURN jsonb_build_object('id',v_order.id,'orderNumber',v_order.order_number,'status',v_order.status,'paymentStatus',v_order.payment_status);
END
$function$;
