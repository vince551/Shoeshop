-- Allow receipt corrections that reverse all previously received units.
ALTER TABLE public.supplier_restock_inventory_movements
 DROP CONSTRAINT IF EXISTS supplier_restock_inventory_movements_quantity_received_after_check;
ALTER TABLE public.supplier_restock_inventory_movements
 ADD CONSTRAINT supplier_restock_inventory_movements_quantity_received_after_check
 CHECK (quantity_received_after >= 0);
