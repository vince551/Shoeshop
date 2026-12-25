-- Link authenticated workshop requests to customer accounts and rate-limit owner login.
ALTER TABLE public.service_requests
  ADD COLUMN IF NOT EXISTS customer_user_id uuid
  REFERENCES neon_auth."user"(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS service_requests_customer_user_created_idx
  ON public.service_requests (customer_user_id, created_at DESC)
  WHERE customer_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.admin_login_attempts (
  identifier_hash text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_login_attempts_locked_until_idx
  ON public.admin_login_attempts (locked_until)
  WHERE locked_until IS NOT NULL;
