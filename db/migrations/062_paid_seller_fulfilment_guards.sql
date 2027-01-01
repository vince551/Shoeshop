-- Keep direct-to-seller fulfilment tied to verified seller payment.
-- Paid seller orders must be resolved through support/admin rather than cancelled
-- by a seller, and physical fulfilment cannot advance before payment is confirmed.
CREATE OR REPLACE FUNCTION public.marketplace_update_seller_order_status(
  p_seller_id BIGINT,
  p_seller_order_id BIGINT,
  p_new_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
AS $function$
DECLARE
  v_order marketplace_seller_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order
  FROM marketplace_seller_orders
  WHERE id=p_seller_order_id AND seller_id=p_seller_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('result','not_found');
  END IF;

  IF p_new_status NOT IN ('accepted','preparing','ready','delivered','cancelled') THEN
    RETURN jsonb_build_object('result','invalid_transition');
  END IF;

  IF v_order.payment_status <> 'paid'
     AND p_new_status IN ('accepted','preparing','ready','delivered') THEN
    RETURN jsonb_build_object('result','payment_required');
  END IF;

  IF v_order.payment_status = 'paid' AND p_new_status = 'cancelled' THEN
    RETURN jsonb_build_object('result','paid_order_support_required');
  END IF;

  IF NOT (
    (v_order.status='pending' AND p_new_status IN ('accepted','cancelled')) OR
    (v_order.status='accepted' AND p_new_status IN ('preparing','cancelled')) OR
    (v_order.status='preparing' AND p_new_status IN ('ready','cancelled')) OR
    (v_order.status='ready' AND p_new_status IN ('delivered','cancelled'))
  ) THEN
    RETURN jsonb_build_object('result','invalid_transition');
  END IF;

  UPDATE marketplace_seller_orders
  SET status=p_new_status,updated_at=NOW()
  WHERE id=p_seller_order_id
  RETURNING * INTO v_order;

  INSERT INTO marketplace_seller_order_history(seller_order_id,status)
  VALUES(v_order.id,v_order.status);

  RETURN jsonb_build_object(
    'result','updated',
    'seller_order',jsonb_build_object(
      'id',v_order.id,
      'order_id',v_order.order_id,
      'status',v_order.status
    )
  );
END
$function$;
