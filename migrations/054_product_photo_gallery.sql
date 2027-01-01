ALTER TABLE products
  ADD COLUMN IF NOT EXISTS gallery_images JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE products
  DROP CONSTRAINT IF EXISTS products_gallery_images_is_array;

ALTER TABLE products
  ADD CONSTRAINT products_gallery_images_is_array
  CHECK (jsonb_typeof(gallery_images) = 'array');
