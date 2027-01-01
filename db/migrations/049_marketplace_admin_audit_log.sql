-- Append-only audit trail for sensitive marketplace administration decisions.
CREATE TABLE IF NOT EXISTS public.marketplace_admin_audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  entity_label TEXT NOT NULL DEFAULT '',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS marketplace_admin_audit_log_created_idx
  ON public.marketplace_admin_audit_log(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS marketplace_admin_audit_log_entity_idx
  ON public.marketplace_admin_audit_log(entity_type, entity_id, created_at DESC);

REVOKE UPDATE, DELETE, TRUNCATE ON public.marketplace_admin_audit_log FROM PUBLIC;
