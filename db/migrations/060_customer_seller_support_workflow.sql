-- Customer/seller conversation support workflow.
ALTER TABLE marketplace_conversations
  DROP CONSTRAINT IF EXISTS marketplace_conversations_status_check;
ALTER TABLE marketplace_conversations
  ADD CONSTRAINT marketplace_conversations_status_check
  CHECK (status IN ('open','closed','escalated'));
ALTER TABLE marketplace_conversations
  ADD COLUMN IF NOT EXISTS escalation_reason TEXT,
  ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closed_by_role TEXT
    CHECK (closed_by_role IS NULL OR closed_by_role IN ('seller','customer','admin'));

CREATE INDEX IF NOT EXISTS marketplace_conversations_escalated_idx
  ON marketplace_conversations(escalated_at DESC)
  WHERE status='escalated';
