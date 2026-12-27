-- Append-only ledger and atomic inventory posting for supplier receipts.
CREATE TABLE IF NOT EXISTS public.supplier_restock_inventory_movements (
 id bigserial PRIMARY KEY,
 restock_id bigint NOT NULL REFERENCES public.supplier_restocks(id) ON DELETE RESTRICT,
 product_id bigint NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
 variant_id bigint REFERENCES public.product_variants(id) ON DELETE RESTRICT,
 quantity_delta integer NOT NULL CHECK (quantity_delta <> 0),
 quantity_received_after integer NOT NULL CHECK (quantity_received_after >= 1),
 reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplier_restock_inventory_movements_restock_idx
 ON public.supplier_restock_inventory_movements(restock_id, created_at DESC);
CREATE INDEX IF NOT EXISTS supplier_restock_inventory_movements_product_idx
 ON public.supplier_restock_inventory_movements(product_id, variant_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.record_supplier_restock_receipt(
 p_restock_id bigint,
 p_has_received boolean,
 p_received integer,
 p_has_expected boolean,
 p_expected date,
 p_reason text
) RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
 v_order public.supplier_restocks%ROWTYPE;
 v_delta integer := 0;
 v_stock_id bigint;
BEGIN
 SELECT * INTO v_order FROM public.supplier_restocks WHERE id=p_restock_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status',404,'error','Supplier order not found.'); END IF;
 IF v_order.cancelled_at IS NOT NULL THEN RETURN jsonb_build_object('status',409,'error','Cancelled supplier orders cannot be edited.'); END IF;
 IF p_has_received AND (p_received IS NULL OR p_received<0 OR p_received>v_order.quantity_ordered) THEN
  RETURN jsonb_build_object('status',400,'error','Received quantity cannot exceed quantity ordered.');
 END IF;
 IF NOT p_has_received AND NOT p_has_expected THEN RETURN jsonb_build_object('status',400,'error','Provide a received quantity or delivery date.'); END IF;
 IF length(trim(COALESCE(p_reason,''))) NOT BETWEEN 1 AND 1000 THEN RETURN jsonb_build_object('status',400,'error','A reason is required for every supplier order update.'); END IF;
 IF p_has_received THEN v_delta := p_received-v_order.quantity_received; END IF;
 IF v_delta<>0 THEN
  IF v_order.product_id IS NULL THEN
   RETURN jsonb_build_object('status',409,'error','This supplier order is not linked to a catalogue product. Link it to a product before recording a delivery so stock can be updated safely.');
  END IF;
  IF v_order.variant_id IS NOT NULL THEN
   UPDATE public.product_variants SET stock_quantity=stock_quantity+v_delta,updated_at=now()
    WHERE id=v_order.variant_id AND product_id=v_order.product_id AND stock_quantity+v_delta>=0
    RETURNING id INTO v_stock_id;
   IF NOT FOUND THEN
    RETURN jsonb_build_object('status',409,'error',CASE WHEN v_delta<0 THEN 'Variant stock has already been sold or adjusted; the received quantity cannot be reduced by that amount.' ELSE 'The selected product variant no longer exists.' END);
   END IF;
  ELSE
   UPDATE public.products SET stock_quantity=COALESCE(stock_quantity,0)+v_delta,updated_at=now()
    WHERE id=v_order.product_id AND COALESCE(stock_quantity,0)+v_delta>=0
    RETURNING id INTO v_stock_id;
   IF NOT FOUND THEN
    RETURN jsonb_build_object('status',409,'error',CASE WHEN v_delta<0 THEN 'Product stock has already been sold or adjusted; the received quantity cannot be reduced by that amount.' ELSE 'The linked catalogue product no longer exists.' END);
   END IF;
  END IF;
  INSERT INTO public.supplier_restock_inventory_movements(restock_id,product_id,variant_id,quantity_delta,quantity_received_after,reason)
  VALUES(p_restock_id,v_order.product_id,v_order.variant_id,v_delta,p_received,p_reason);
 END IF;
 UPDATE public.supplier_restocks SET
  quantity_received=CASE WHEN p_has_received THEN p_received ELSE quantity_received END,
  fully_received_at=CASE WHEN p_has_received AND p_received=quantity_ordered THEN COALESCE(fully_received_at,now()) WHEN p_has_received AND p_received<quantity_ordered THEN NULL ELSE fully_received_at END,
  expected_delivery_at=CASE WHEN p_has_expected THEN p_expected ELSE expected_delivery_at END,
  updated_at=now()
 WHERE id=p_restock_id RETURNING * INTO v_order;
 INSERT INTO public.supplier_restock_events(restock_id,event_type,reason,changes)
 VALUES(p_restock_id,CASE WHEN p_has_received THEN 'receipt_updated' ELSE 'delivery_date_changed' END,p_reason,
  jsonb_build_object('quantity_received',jsonb_build_object('from',v_order.quantity_received-v_delta,'to',v_order.quantity_received),
  'expected_delivery_at',jsonb_build_object('to',v_order.expected_delivery_at)));
 RETURN jsonb_build_object('status',200,'restock',to_jsonb(v_order));
END;
$$;
