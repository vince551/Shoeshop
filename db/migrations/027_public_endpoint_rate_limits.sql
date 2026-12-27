-- Persist per-IP limits for public order, service-request and tracking endpoints.
CREATE TABLE IF NOT EXISTS public.public_request_limits (
  identifier_hash text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS public_request_limits_window_idx
  ON public.public_request_limits (window_started_at);
