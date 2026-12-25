-- Record each order status transition for customer-facing tracking.
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('pending','confirmed','processing','ready','completed','cancelled')),
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_status_history_order_time_idx
  ON public.order_status_history(order_id, changed_at ASC, id ASC);

CREATE OR REPLACE FUNCTION public.record_order_status_history()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.order_status_history(order_id, status, changed_at)
    VALUES (NEW.id, NEW.status, COALESCE(NEW.updated_at, NEW.created_at, now()));
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS orders_record_status_history ON public.orders;
CREATE TRIGGER orders_record_status_history
AFTER INSERT OR UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.record_order_status_history();

-- Existing orders get a baseline entry. Earlier transitions cannot be reconstructed,
-- so this records only the current status at the time history tracking is introduced.
INSERT INTO public.order_status_history(order_id, status, changed_at)
SELECT o.id, o.status, COALESCE(o.updated_at, o.created_at, now())
FROM public.orders o
WHERE NOT EXISTS (
  SELECT 1 FROM public.order_status_history h WHERE h.order_id = o.id
);
