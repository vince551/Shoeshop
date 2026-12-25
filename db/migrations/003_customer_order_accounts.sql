-- Link authenticated customer accounts to their orders.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_user_id uuid
  REFERENCES neon_auth."user"(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS orders_customer_user_created_idx
  ON public.orders(customer_user_id, created_at DESC);

-- Preserve the existing guest-checkout function and add an authenticated overload.
CREATE OR REPLACE FUNCTION public.place_shop_order(
  p_customer_name text,
  p_phone text,
  p_delivery_location text,
  p_items jsonb,
  p_customer_user_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
AS $function$
DECLARE
  v_order jsonb;
  v_order_number text;
BEGIN
  v_order := public.place_shop_order(
    p_customer_name, p_phone, p_delivery_location, p_items
  );
  v_order_number := v_order->>'orderNumber';

  UPDATE public.orders
  SET customer_user_id = p_customer_user_id
  WHERE order_number = v_order_number;

  RETURN v_order;
END;
$function$;
