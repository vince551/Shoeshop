-- Stable public URLs for approved independent seller storefronts.
ALTER TABLE marketplace_sellers ADD COLUMN IF NOT EXISTS store_slug TEXT;

UPDATE marketplace_sellers
SET store_slug = COALESCE(NULLIF(trim(both '-' from regexp_replace(lower(display_name),'[^a-z0-9]+','-','g')),''),'seller') || '-' || id::text
WHERE store_slug IS NULL OR store_slug='';

CREATE UNIQUE INDEX IF NOT EXISTS marketplace_sellers_store_slug_uidx
  ON marketplace_sellers(store_slug);

CREATE OR REPLACE FUNCTION public.set_marketplace_seller_store_slug()
RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF NEW.store_slug IS NULL OR NEW.store_slug='' THEN
    NEW.store_slug := COALESCE(NULLIF(trim(both '-' from regexp_replace(lower(NEW.display_name),'[^a-z0-9]+','-','g')),''),'seller') || '-' || NEW.id::text;
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS marketplace_seller_store_slug_insert ON public.marketplace_sellers;
CREATE TRIGGER marketplace_seller_store_slug_insert
BEFORE INSERT ON public.marketplace_sellers
FOR EACH ROW EXECUTE FUNCTION public.set_marketplace_seller_store_slug();
