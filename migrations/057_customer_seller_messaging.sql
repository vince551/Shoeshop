CREATE TABLE IF NOT EXISTS marketplace_conversations (
  id BIGSERIAL PRIMARY KEY,
  customer_user_id TEXT NOT NULL,
  seller_id BIGINT NOT NULL REFERENCES marketplace_sellers(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(customer_user_id,seller_id,product_id)
);
CREATE INDEX IF NOT EXISTS marketplace_conversations_customer_idx ON marketplace_conversations(customer_user_id,last_message_at DESC);
CREATE INDEX IF NOT EXISTS marketplace_conversations_seller_idx ON marketplace_conversations(seller_id,last_message_at DESC);
CREATE TABLE IF NOT EXISTS marketplace_messages (
  id BIGSERIAL PRIMARY KEY,
  conversation_id BIGINT NOT NULL REFERENCES marketplace_conversations(id) ON DELETE CASCADE,
  sender_user_id TEXT NOT NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('customer','seller')),
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS marketplace_messages_conversation_idx ON marketplace_messages(conversation_id,created_at,id);
