-- Ensure each seller fulfilment transition creates a customer-visible notification.
-- The API dispatches browser push only after this transaction commits.

CREATE OR REPLACE FUNCTION public.marketplace_update_seller_order_status(
  p_seller_id bigint,
  p_seller_order_id bigint,
  p_new_status text
)
RETURNS jsonb
LANGUAGE plpgsql
AS $function$
DECLARE
  v_order marketplace_seller_orders%ROWTYPE;
  v_order_number text;
  v_seller_name text;
  v_title text;
  v_message text;
BEGIN
  SELECT * INTO v_order
  FROM marketplace_seller_orders
  WHERE id=p_seller_order_id AND seller_id=p_seller_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('result','not_found');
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

  SELECT o.order_number,s.display_name
  INTO v_order_number,v_seller_name
  FROM orders o
  JOIN marketplace_sellers s ON s.id=v_order.seller_id
  WHERE o.id=v_order.order_id;

  v_title := CASE v_order.status
    WHEN 'accepted' THEN 'Seller accepted your order'
    WHEN 'preparing' THEN 'Your order is being prepared'
    WHEN 'ready' THEN 'Your order is ready'
    WHEN 'delivered' THEN 'Your order has been delivered'
    WHEN 'cancelled' THEN 'Seller fulfilment was cancelled'
  END;

  v_message := CASE v_order.status
    WHEN 'accepted' THEN v_seller_name || ' has accepted order ' || v_order_number || '.'
    WHEN 'preparing' THEN v_seller_name || ' is preparing your items for order ' || v_order_number || '.'
    WHEN 'ready' THEN v_seller_name || ' has marked your items ready for order ' || v_order_number || '.'
    WHEN 'delivered' THEN v_seller_name || ' has confirmed delivery for order ' || v_order_number || '.'
    WHEN 'cancelled' THEN v_seller_name || ' has cancelled fulfilment for order ' || v_order_number || '. The Shoeshop team will follow up.'
  END;

  INSERT INTO marketplace_customer_order_notifications
    (order_id,seller_order_id,status,title,message)
  VALUES
    (v_order.order_id,v_order.id,v_order.status,v_title,v_message);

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
