-- An accepted supplier quotation can authorise at most one purchase order.
-- Existing duplicate links were checked before introducing this constraint.
CREATE UNIQUE INDEX IF NOT EXISTS supplier_restocks_quotation_id_unique_idx
 ON public.supplier_restocks(quotation_id)
 WHERE quotation_id IS NOT NULL;
