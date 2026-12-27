-- Preserve supplier quote selection decisions and their audit timestamps.
ALTER TABLE public.supplier_quotations
 ADD COLUMN IF NOT EXISTS decision_notes text NOT NULL DEFAULT '' CHECK(length(decision_notes)<=1000),
 ADD COLUMN IF NOT EXISTS decided_at timestamptz;
CREATE INDEX IF NOT EXISTS supplier_quotations_status_decided_idx ON public.supplier_quotations(status,decided_at DESC);
