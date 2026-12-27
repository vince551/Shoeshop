-- Supplier quotation history and comparable landed-cost records. Apply separately.
CREATE TABLE IF NOT EXISTS public.supplier_quotations (
 id bigserial PRIMARY KEY,
 product_id bigint REFERENCES public.products(id) ON DELETE SET NULL,
 variant_id bigint REFERENCES public.product_variants(id) ON DELETE SET NULL,
 product_name text NOT NULL CHECK(length(trim(product_name)) BETWEEN 1 AND 140),
 variant_label text NOT NULL DEFAULT '' CHECK(length(variant_label)<=80),
 supplier_name text NOT NULL CHECK(length(trim(supplier_name)) BETWEEN 1 AND 140),
 quantity_quoted integer NOT NULL CHECK(quantity_quoted BETWEEN 1 AND 100000),
 unit_price_kes integer NOT NULL CHECK(unit_price_kes>=0),
 delivery_fee_kes integer NOT NULL DEFAULT 0 CHECK(delivery_fee_kes>=0),
 quoted_at date NOT NULL DEFAULT CURRENT_DATE,
 valid_until date,
 status text NOT NULL DEFAULT 'received' CHECK(status IN ('received','accepted','declined')),
 notes text NOT NULL DEFAULT '' CHECK(length(notes)<=1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(variant_id IS NULL OR product_id IS NOT NULL),
 CHECK(valid_until IS NULL OR valid_until>=quoted_at)
);
CREATE INDEX IF NOT EXISTS supplier_quotations_product_variant_date_idx ON public.supplier_quotations(product_id,variant_id,quoted_at DESC);
CREATE INDEX IF NOT EXISTS supplier_quotations_supplier_date_idx ON public.supplier_quotations(lower(trim(supplier_name)),quoted_at DESC);
