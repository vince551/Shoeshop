-- Allow ShoeShop administrators to participate in escalated customer conversations.
ALTER TABLE marketplace_messages
  DROP CONSTRAINT IF EXISTS marketplace_messages_sender_role_check;
ALTER TABLE marketplace_messages
  ADD CONSTRAINT marketplace_messages_sender_role_check
  CHECK (sender_role IN ('customer','seller','admin'));
