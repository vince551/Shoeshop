-- Supplier restock register. Apply separately from application deployment.
CREATE TABLE IF NOT EXISTS public.supplier_restocks (
 id bigserial PRIMARY KEY,
 product_id bigint REFERENCES public.products(id) ON DELETE SET NULL,
 variant_id bigint REFERENCES public.product_variants(id) ON DELETE SET NULL,
 product_name text NOT NULL CHECK(length(trim(product_name)) BETWEEN 1 AND 140),
 variant_label text NOT NULL DEFAULT '',
 supplier_name text NOT NULL DEFAULT '' CHECK(length(supplier_name)<=140),
 quantity_ordered integer NOT NULL CHECK(quantity_ordered BETWEEN 1 AND 100000),
 quantity_received integer NOT NULL DEFAULT 0 CHECK(quantity_received>=0 AND quantity_received<=quantity_ordered),
 unit_cost_kes integer CHECK(unit_cost_kes IS NULL OR unit_cost_kes>=0),
 notes text NOT NULL DEFAULT '' CHECK(length(notes)<=1000),
 ordered_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(variant_id IS NULL OR product_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS supplier_restocks_ordered_at_idx ON public.supplier_restocks(ordered_at DESC);
