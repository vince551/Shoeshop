-- Record when an order is first marked fully received.
-- Existing completed records remain NULL because their historical receipt date is unknown.
ALTER TABLE public.supplier_restocks
 ADD COLUMN IF NOT EXISTS fully_received_at timestamptz;

CREATE INDEX IF NOT EXISTS supplier_restocks_fully_received_idx
 ON public.supplier_restocks(fully_received_at)
 WHERE fully_received_at IS NOT NULL;
