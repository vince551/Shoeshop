-- Append-only ledger for stock posted from supplier order receipts.
CREATE TABLE IF NOT EXISTS public.supplier_restock_inventory_movements (
 id bigserial PRIMARY KEY,
 restock_id bigint NOT NULL REFERENCES public.supplier_restocks(id) ON DELETE RESTRICT,
 product_id bigint NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
 variant_id bigint REFERENCES public.product_variants(id) ON DELETE RESTRICT,
 quantity_delta integer NOT NULL CHECK (quantity_delta <> 0),
 quantity_received_after integer NOT NULL CHECK (quantity_received_after >= 1),
 reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (variant_id IS NULL OR product_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS supplier_restock_inventory_movements_restock_idx
 ON public.supplier_restock_inventory_movements(restock_id, created_at DESC);
CREATE INDEX IF NOT EXISTS supplier_restock_inventory_movements_product_idx
 ON public.supplier_restock_inventory_movements(product_id, variant_id, created_at DESC);
