-- Add owner-issued quotations and customer decisions to custom shoe and repair requests.
ALTER TABLE public.service_requests
  ADD COLUMN IF NOT EXISTS quote_amount_kes integer,
  ADD COLUMN IF NOT EXISTS quote_note text,
  ADD COLUMN IF NOT EXISTS quote_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_decision text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS customer_decided_at timestamptz;

ALTER TABLE public.service_requests
  ADD CONSTRAINT service_requests_quote_amount_check
  CHECK (quote_amount_kes IS NULL OR quote_amount_kes >= 0);

ALTER TABLE public.service_requests
  ADD CONSTRAINT service_requests_customer_decision_check
  CHECK (customer_decision = ANY (ARRAY['pending'::text, 'accepted'::text, 'declined'::text]));
