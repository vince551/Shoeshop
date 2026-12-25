-- Enforce non-negative finite inventory while preserving NULL as unlimited / made-to-order stock.
ALTER TABLE public.products
  ADD CONSTRAINT products_stock_quantity_nonnegative_check
  CHECK (stock_quantity IS NULL OR stock_quantity >= 0);
