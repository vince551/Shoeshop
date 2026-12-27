-- Supplier order cancellation and immutable operational audit history.
ALTER TABLE public.supplier_restocks
 ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
 ADD COLUMN IF NOT EXISTS cancellation_reason text;
ALTER TABLE public.supplier_restocks
 ADD CONSTRAINT supplier_restocks_cancellation_reason_check
 CHECK (cancellation_reason IS NULL OR length(trim(cancellation_reason)) BETWEEN 1 AND 1000);
CREATE TABLE IF NOT EXISTS public.supplier_restock_events (
 id bigserial PRIMARY KEY,
 restock_id bigint NOT NULL REFERENCES public.supplier_restocks(id) ON DELETE CASCADE,
 event_type text NOT NULL CHECK (event_type IN ('created','delivery_date_changed','receipt_updated','cancelled')),
 reason text NOT NULL DEFAULT '',
 changes jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplier_restock_events_restock_created_idx ON public.supplier_restock_events(restock_id, created_at DESC);
