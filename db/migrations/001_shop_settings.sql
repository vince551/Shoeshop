CREATE TABLE IF NOT EXISTS shop_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_name TEXT NOT NULL DEFAULT 'Shoeshop',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT 'Kenya',
  delivery_note TEXT NOT NULL DEFAULT 'Delivery arrangements confirmed with each order',
  instagram_url TEXT NOT NULL DEFAULT '',
  facebook_url TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO shop_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;
