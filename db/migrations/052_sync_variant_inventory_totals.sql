-- Keep the product-level stock total synchronized with per-size/per-colour inventory.
-- Checkout and cancellation already decrement/restore product_variants atomically;
-- this trigger keeps the parent product quantity accurate for seller/admin summaries.
UPDATE public.products p
SET stock_quantity = (SELECT COALESCE(SUM(v.stock_quantity),0)::INTEGER FROM public.product_variants v WHERE v.product_id=p.id)
WHERE EXISTS (SELECT 1 FROM public.product_variants v WHERE v.product_id=p.id);

CREATE OR REPLACE FUNCTION public.sync_product_stock_from_variants()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_product_id BIGINT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_product_id := OLD.product_id;
  ELSE
    v_product_id := NEW.product_id;
  END IF;

  UPDATE public.products
  SET stock_quantity = COALESCE((
    SELECT SUM(stock_quantity)::INTEGER
    FROM public.product_variants
    WHERE product_id = v_product_id
  ), 0),
  updated_at = NOW()
  WHERE id = v_product_id;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS product_variants_sync_parent_stock ON public.product_variants;
CREATE TRIGGER product_variants_sync_parent_stock
AFTER INSERT OR UPDATE OF stock_quantity OR DELETE
ON public.product_variants
FOR EACH ROW
EXECUTE FUNCTION public.sync_product_stock_from_variants();
