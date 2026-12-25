ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS payment_recorded_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_note text;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_reference_length_check
  CHECK (payment_reference IS NULL OR length(payment_reference) <= 120);

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_note_length_check
  CHECK (payment_note IS NULL OR length(payment_note) <= 500);
