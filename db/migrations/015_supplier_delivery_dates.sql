-- Expected supplier delivery date. Apply after migration 014.
ALTER TABLE public.supplier_restocks
 ADD COLUMN IF NOT EXISTS expected_delivery_at date;

CREATE INDEX IF NOT EXISTS supplier_restocks_expected_delivery_idx
 ON public.supplier_restocks(expected_delivery_at)
 WHERE expected_delivery_at IS NOT NULL;
