-- Ensure every marketplace checkout creates one fulfilment record per seller.
-- This trigger runs in the same transaction as order_items insertion, so an order
-- cannot commit without its seller fulfilment rows.
CREATE OR REPLACE FUNCTION public.create_marketplace_seller_order_from_item()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_seller_id BIGINT;
BEGIN
  IF NEW.product_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT seller_id INTO v_seller_id
  FROM public.products
  WHERE id = NEW.product_id;

  IF v_seller_id IS NOT NULL THEN
    INSERT INTO public.marketplace_seller_orders(order_id, seller_id, status)
    VALUES (NEW.order_id, v_seller_id, 'pending')
    ON CONFLICT (order_id, seller_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS order_items_create_marketplace_seller_order ON public.order_items;
CREATE TRIGGER order_items_create_marketplace_seller_order
AFTER INSERT ON public.order_items
FOR EACH ROW
EXECUTE FUNCTION public.create_marketplace_seller_order_from_item();
