-- Link a supplier purchase order to the accepted quotation that authorised its terms.
ALTER TABLE public.supplier_restocks
 ADD COLUMN IF NOT EXISTS quotation_id bigint REFERENCES public.supplier_quotations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS supplier_restocks_quotation_id_idx ON public.supplier_restocks(quotation_id) WHERE quotation_id IS NOT NULL;
