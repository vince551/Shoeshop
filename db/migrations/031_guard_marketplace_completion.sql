CREATE OR REPLACE FUNCTION public.guard_marketplace_order_completion()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed'
     AND EXISTS (
       SELECT 1
       FROM order_items oi
       JOIN products p ON p.id=oi.product_id
       JOIN marketplace_sellers s ON s.id=p.seller_id
       LEFT JOIN marketplace_seller_orders so ON so.order_id=oi.order_id AND so.seller_id=p.seller_id
       WHERE oi.order_id=NEW.id
         AND (so.id IS NULL OR so.status<>'delivered')
     ) THEN
    RAISE EXCEPTION 'Every marketplace seller must mark their items delivered before the administrator can complete this order.'
      USING ERRCODE='22023';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS orders_marketplace_completion_guard ON orders;
CREATE TRIGGER orders_marketplace_completion_guard
BEFORE UPDATE OF status ON orders
FOR EACH ROW EXECUTE FUNCTION public.guard_marketplace_order_completion();
