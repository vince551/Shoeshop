import { sql } from '../lib/db.js';
import { requireAdmin } from '../lib/adminAuth.js';
const clean=(v,max=500)=>String(v??'').trim().slice(0,max);
const validDate=v=>v==null||v===''||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v);
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');if(!requireAdmin(req,res))return;
 try{
  if(req.method==='GET'){
   const restocks=await sql`SELECT r.id,r.product_id,r.variant_id,r.product_name,r.variant_label,r.supplier_name,r.quantity_ordered,r.quantity_received,r.unit_cost_kes,r.notes,r.quotation_id,r.expected_delivery_at,r.fully_received_at,r.ordered_at,r.updated_at,r.cancelled_at,r.cancellation_reason,COALESCE((SELECT json_agg(json_build_object('id',e.id,'event_type',e.event_type,'reason',e.reason,'changes',e.changes,'created_at',e.created_at) ORDER BY e.created_at DESC) FROM supplier_restock_events e WHERE e.restock_id=r.id),'[]'::json) AS events FROM supplier_restocks r ORDER BY (r.cancelled_at IS NULL) DESC,(r.quantity_ordered-r.quantity_received)>0 DESC,(r.expected_delivery_at<CURRENT_DATE AND r.expected_delivery_at IS NOT NULL) DESC,r.ordered_at DESC LIMIT 300`;
   return res.status(200).json({restocks});
  }
  if(req.method==='POST'){
   const b=req.body||{},pid=b.product_id==null?null:Number(b.product_id),vid=b.variant_id==null?null:Number(b.variant_id),name=clean(b.product_name,140),supplier=clean(b.supplier_name,140),label=clean(b.variant_label,80),ordered=Number(b.quantity_ordered),received=Number(b.quantity_received??0),cost=b.unit_cost_kes==null||b.unit_cost_kes===''?null:Number(b.unit_cost_kes),expected=b.expected_delivery_at==null||b.expected_delivery_at===''?null:clean(b.expected_delivery_at,10);
   const quotationId=b.quotation_id==null||b.quotation_id===''?null:Number(b.quotation_id);
   if(quotationId!==null&&(!Number.isSafeInteger(quotationId)||quotationId<1))return res.status(400).json({error:'Invalid quotation reference.'});
   if(!name||!Number.isSafeInteger(ordered)||ordered<1||ordered>100000||!Number.isSafeInteger(received)||received!==0||received>ordered||(pid!==null&&(!Number.isSafeInteger(pid)||pid<1))||(vid!==null&&(!Number.isSafeInteger(vid)||vid<1))||(cost!==null&&(!Number.isSafeInteger(cost)||cost<0))||!validDate(expected))return res.status(400).json({error:'Enter a product, valid quantities, delivery date and a non-negative unit cost.'});
   if(quotationId!==null){const [linked]=await sql`SELECT id FROM supplier_restocks WHERE quotation_id=${quotationId} LIMIT 1`;if(linked)return res.status(409).json({error:'This accepted quotation has already been used for purchase order #'+linked.id+'. Create a new quotation before preparing another order.'});const [q]=await sql`SELECT id,product_id,variant_id,supplier_name,quantity_quoted,unit_price_kes,status,valid_until FROM supplier_quotations WHERE id=${quotationId}`;if(!q||q.status!=='accepted'||(q.valid_until&&String(q.valid_until).slice(0,10)<new Date().toISOString().slice(0,10))||Number(q.product_id)!==pid||(q.variant_id==null?null:Number(q.variant_id))!==vid||String(q.supplier_name).trim().toLowerCase()!==supplier.trim().toLowerCase()||Number(q.quantity_quoted)!==ordered||Number(q.unit_price_kes)!==cost)return res.status(409).json({error:'The linked quotation must be accepted, current, and match the product, variant, supplier, quantity and unit cost exactly.'});}
   const [row]=await sql`WITH inserted AS (INSERT INTO supplier_restocks(product_id,variant_id,product_name,variant_label,supplier_name,quantity_ordered,quantity_received,unit_cost_kes,notes,quotation_id,expected_delivery_at,fully_received_at) VALUES(${pid},${vid},${name},${label},${supplier},${ordered},${received},${cost},${clean(b.notes,1000)},${quotationId},${expected},CASE WHEN ${received}=${ordered} THEN now() ELSE NULL END) RETURNING *) INSERT INTO supplier_restock_events(restock_id,event_type,reason,changes) SELECT id,'created','',jsonb_build_object('quantity_ordered',quantity_ordered,'supplier_name',supplier_name,'unit_cost_kes',unit_cost_kes,'expected_delivery_at',expected_delivery_at) FROM inserted RETURNING restock_id`;
   const [saved]=await sql`SELECT * FROM supplier_restocks WHERE id=${row.restock_id}`;return res.status(201).json({restock:saved});
  }
  if(req.method==='PATCH'){
   const b=req.body||{},id=Number(b.id),reason=clean(b.reason,1000),action=String(b.action||''),hasReceived=Object.prototype.hasOwnProperty.call(b,'quantity_received'),hasExpected=Object.prototype.hasOwnProperty.call(b,'expected_delivery_at'),received=hasReceived?Number(b.quantity_received):null,expected=hasExpected?(b.expected_delivery_at==null||b.expected_delivery_at===''?null:clean(b.expected_delivery_at,10)):null;
   if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Provide a valid supplier order.'});
   if(action==='amend'){
    const hasQuantity=Object.prototype.hasOwnProperty.call(b,'quantity_ordered'),hasCost=Object.prototype.hasOwnProperty.call(b,'unit_cost_kes');
    const quantity=hasQuantity?Number(b.quantity_ordered):null,cost=hasCost?(b.unit_cost_kes==null||b.unit_cost_kes===''?null:Number(b.unit_cost_kes)):null;
    if((!hasQuantity&&!hasCost)||(hasQuantity&&(!Number.isSafeInteger(quantity)||quantity<1||quantity>100000))||(hasCost&&cost!==null&&(!Number.isSafeInteger(cost)||cost<0)))return res.status(400).json({error:'Enter a valid amended quantity and/or non-negative unit cost.'});
    if(!reason)return res.status(400).json({error:'A reason is required for every supplier order amendment.'});
    const [row]=await sql`WITH prior_row AS (SELECT * FROM supplier_restocks WHERE id=${id} FOR UPDATE), changed AS (UPDATE supplier_restocks r SET quantity_ordered=CASE WHEN ${hasQuantity} THEN ${quantity} ELSE r.quantity_ordered END,unit_cost_kes=CASE WHEN ${hasCost} THEN ${cost} ELSE r.unit_cost_kes END,fully_received_at=CASE WHEN ${hasQuantity} AND ${quantity}=r.quantity_received THEN COALESCE(r.fully_received_at,now()) WHEN ${hasQuantity} AND ${quantity}>r.quantity_received THEN NULL ELSE r.fully_received_at END,updated_at=now() FROM prior_row p WHERE r.id=p.id AND r.cancelled_at IS NULL AND r.quotation_id IS NULL AND p.quantity_received<p.quantity_ordered AND (NOT ${hasQuantity} OR ${quantity}>=p.quantity_received) RETURNING r.*), logged AS (INSERT INTO supplier_restock_events(restock_id,event_type,reason,changes) SELECT c.id,'amended',${reason},jsonb_build_object('quantity_ordered',jsonb_build_object('from',p.quantity_ordered,'to',c.quantity_ordered),'unit_cost_kes',jsonb_build_object('from',p.unit_cost_kes,'to',c.unit_cost_kes)) FROM changed c JOIN prior_row p ON p.id=c.id RETURNING restock_id) SELECT c.* FROM changed c JOIN logged l ON l.restock_id=c.id`;
    if(!row){const [existing]=await sql`SELECT id,cancelled_at,quotation_id,quantity_received,quantity_ordered FROM supplier_restocks WHERE id=${id}`;if(!existing)return res.status(404).json({error:'Supplier order not found.'});if(existing.cancelled_at)return res.status(409).json({error:'Cancelled supplier orders cannot be amended.'});if(existing.quotation_id!==null)return res.status(409).json({error:'This order is linked to an accepted quotation. Its quoted quantity and unit price cannot be amended.'});if(Number(existing.quantity_received)>=Number(existing.quantity_ordered))return res.status(409).json({error:'Fully received orders cannot be amended.'});return res.status(400).json({error:'The amended quantity cannot be lower than the quantity already received.'});}
    return res.status(200).json({restock:row});
   }
   if(action==='cancel'){
    if(!reason)return res.status(400).json({error:'A cancellation reason is required.'});
    const [row]=await sql`WITH target AS (SELECT id FROM supplier_restocks WHERE id=${id} FOR UPDATE), changed AS (UPDATE supplier_restocks r SET cancelled_at=now(),cancellation_reason=${reason},updated_at=now() FROM target t WHERE r.id=t.id AND r.cancelled_at IS NULL AND r.quantity_received<r.quantity_ordered AND NOT EXISTS(SELECT 1 FROM supplier_invoices i WHERE i.restock_id=r.id) RETURNING r.*) INSERT INTO supplier_restock_events(restock_id,event_type,reason,changes) SELECT id,'cancelled',cancellation_reason,jsonb_build_object('outstanding_quantity',quantity_ordered-quantity_received) FROM changed RETURNING restock_id`;
    if(!row){const [existing]=await sql`SELECT r.id,r.cancelled_at,r.quantity_received,r.quantity_ordered,EXISTS(SELECT 1 FROM supplier_invoices i WHERE i.restock_id=r.id) AS has_invoice FROM supplier_restocks r WHERE r.id=${id}`;if(!existing)return res.status(404).json({error:'Supplier order not found.'});return res.status(409).json({error:existing.cancelled_at?'This supplier order is already cancelled.':existing.has_invoice?'This supplier order has a recorded supplier invoice and cannot be cancelled.':'A fully received order cannot be cancelled.'});}
    const [saved]=await sql`SELECT * FROM supplier_restocks WHERE id=${id}`;return res.status(200).json({restock:saved});
   }
   if((!hasReceived&&!hasExpected)||(hasReceived&&(!Number.isSafeInteger(received)||received<0))||(hasExpected&&!validDate(expected)))return res.status(400).json({error:'Provide a valid received quantity or delivery date.'});
   if(!reason)return res.status(400).json({error:'A reason is required for every supplier order update.'});
   const result=await sql.begin(async tx=>{
    const [prior]=await tx\`SELECT * FROM supplier_restocks WHERE id=${id} FOR UPDATE\`;
    if(!prior)return {status:404,error:'Supplier order not found.'};
    if(prior.cancelled_at)return {status:409,error:'Cancelled supplier orders cannot be edited.'};
    if(hasReceived&&received>Number(prior.quantity_ordered))return {status:400,error:'Received quantity cannot exceed quantity ordered.'};
    const nextReceived=hasReceived?received:Number(prior.quantity_received),delta=nextReceived-Number(prior.quantity_received);
    if(delta!==0){
     if(prior.product_id==null)return {status:409,error:'This supplier order is not linked to a catalogue product. Link it to a product before recording a delivery so stock can be updated safely.'};
     if(prior.variant_id!=null){
      const [stock]=await tx\`UPDATE product_variants SET stock_quantity=stock_quantity+${delta},updated_at=now() WHERE id=${prior.variant_id} AND product_id=${prior.product_id} AND stock_quantity+${delta}>=0 RETURNING id\`;
      if(!stock)return {status:409,error:delta<0?'Stock has already been sold or adjusted; the received quantity cannot be reduced by that amount.':'The selected product variant no longer exists. Refresh the catalogue and try again.'};
     }else{
      const [stock]=await tx\`UPDATE products SET stock_quantity=COALESCE(stock_quantity,0)+${delta},updated_at=now() WHERE id=${prior.product_id} AND COALESCE(stock_quantity,0)+${delta}>=0 RETURNING id\`;
      if(!stock)return {status:409,error:delta<0?'Product stock has already been sold or adjusted; the received quantity cannot be reduced by that amount.':'The linked catalogue product no longer exists.'};
     }
     await tx\`INSERT INTO supplier_restock_inventory_movements(restock_id,product_id,variant_id,quantity_delta,quantity_received_after,reason) VALUES(${id},${prior.product_id},${prior.variant_id},${delta},${nextReceived},${reason})\`;
    }
    const [row]=await tx\`UPDATE supplier_restocks SET quantity_received=${nextReceived},fully_received_at=CASE WHEN ${hasReceived} AND ${nextReceived}=quantity_ordered THEN COALESCE(fully_received_at,now()) WHEN ${hasReceived} AND ${nextReceived}<quantity_ordered THEN NULL ELSE fully_received_at END,expected_delivery_at=CASE WHEN ${hasExpected} THEN ${expected}::date ELSE expected_delivery_at END,updated_at=now() WHERE id=${id} RETURNING *\`;
    await tx\`INSERT INTO supplier_restock_events(restock_id,event_type,reason,changes) VALUES(${id},${hasReceived?'receipt_updated':'delivery_date_changed'},${reason},jsonb_build_object('quantity_received',jsonb_build_object('from',${prior.quantity_received},'to',${nextReceived}),'expected_delivery_at',jsonb_build_object('from',${prior.expected_delivery_at},'to',${hasExpected?expected:prior.expected_delivery_at})))\`;
    return {status:200,restock:row};
   });
   if(result.error)return res.status(result.status).json({error:result.error});
   return res.status(200).json({restock:result.restock});
  }
  res.setHeader('Allow','GET, POST, PATCH');return res.status(405).json({error:'Method not allowed.'});
 }catch(error){if(error?.code==='23505'&&String(error?.constraint||'').includes('supplier_restocks_quotation_id_unique_idx'))return res.status(409).json({error:'This accepted quotation has already been used for another purchase order. Create a new quotation before preparing another order.'});console.error('Admin restocks error:',error);return res.status(500).json({error:'Unable to manage supplier restocks.'});}
}
