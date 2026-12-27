-- Record controlled supplier order amendments.
ALTER TABLE public.supplier_restock_events DROP CONSTRAINT IF EXISTS supplier_restock_events_event_type_check;
ALTER TABLE public.supplier_restock_events ADD CONSTRAINT supplier_restock_events_event_type_check CHECK (event_type IN ('created','amended','delivery_date_changed','receipt_updated','cancelled'));
