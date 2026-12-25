-- Prevent duplicate custom-shoe and repair requests after retries or lost responses.
ALTER TABLE public.service_requests ADD COLUMN IF NOT EXISTS idempotency_key uuid;
ALTER TABLE public.service_requests ADD COLUMN IF NOT EXISTS idempotency_fingerprint text;
CREATE UNIQUE INDEX IF NOT EXISTS service_requests_idempotency_key_uidx
  ON public.service_requests(idempotency_key)
  WHERE idempotency_key IS NOT NULL;
