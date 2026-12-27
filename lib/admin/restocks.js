import { sql } from '../lib/db.js';
import { requireAdmin } from '../lib/adminAuth.js';
const clean=(v,max=500)=>String(v??'').trim().slice(0,max);
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');if(!requireAdmin(req,res))return;
 try{
  if(req.method==='GET'){const restocks=await sql`SELECT id,product_id,variant_id,product_name,variant_label,supplier_name,quantity_ordered,quantity_received,unit_cost_kes,notes,expected_delivery_at,ordered_at,updated_at FROM supplier_restocks ORDER BY (quantity_ordered-quantity_received)>0 DESC,(expected_delivery_at<CURRENT_DATE AND expected_delivery_at IS NOT NULL) DESC,ordered_at DESC LIMIT 300`;return res.status(200).json({restocks});}
  if(req.method==='POST'){
   const b=req.body||{},pid=b.product_id==null?null:Number(b.product_id),vid=b.variant_id==null?null:Number(b.variant_id),name=clean(b.product_name,140),supplier=clean(b.supplier_name,140),label=clean(b.variant_label,80),ordered=Number(b.quantity_ordered),received=Number(b.quantity_received??0),cost=b.unit_cost_kes==null||b.unit_cost_kes===''?null:Number(b.unit_cost_kes),expected=b.expected_delivery_at==null||b.expected_delivery_at===''?null:clean(b.expected_delivery_at,10);
   if(!name||!Number.isSafeInteger(ordered)||ordered<1||ordered>100000||!Number.isSafeInteger(received)||received<0||received>ordered||(pid!==null&&(!Number.isSafeInteger(pid)||pid<1))||(vid!==null&&(!Number.isSafeInteger(vid)||vid<1))||(cost!==null&&(!Number.isSafeInteger(cost)||cost<0))||(expected!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(expected)||!Number.isFinite(Date.parse(expected+'T00:00:00Z'))||new Date(expected+'T00:00:00Z').toISOString().slice(0,10)!==expected)))return res.status(400).json({error:'Enter a product, valid quantities and a non-negative unit cost.'});
   const [row]=await sql`INSERT INTO supplier_restocks(product_id,variant_id,product_name,variant_label,supplier_name,quantity_ordered,quantity_received,unit_cost_kes,notes,expected_delivery_at) VALUES(${pid},${vid},${name},${label},${supplier},${ordered},${received},${cost},${clean(b.notes,1000)},${expected}) RETURNING *`;return res.status(201).json({restock:row});
  }
  if(req.method==='PATCH'){
   const b=req.body||{},id=Number(b.id),hasReceived=Object.prototype.hasOwnProperty.call(b,'quantity_received'),hasExpected=Object.prototype.hasOwnProperty.call(b,'expected_delivery_at'),received=hasReceived?Number(b.quantity_received):null,expected=hasExpected?(b.expected_delivery_at==null||b.expected_delivery_at===''?null:clean(b.expected_delivery_at,10)):null;
   if(!Number.isSafeInteger(id)||id<1||(!hasReceived&&!hasExpected)||(hasReceived&&(!Number.isSafeInteger(received)||received<0))||(hasExpected&&expected!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(expected)||!Number.isFinite(Date.parse(expected+'T00:00:00Z'))||new Date(expected+'T00:00:00Z').toISOString().slice(0,10)!==expected)))return res.status(400).json({error:'Provide a valid record and delivery date or received quantity.'});
   const [row]=await sql`UPDATE supplier_restocks SET quantity_received=CASE WHEN ${hasReceived} THEN ${received} ELSE quantity_received END,expected_delivery_at=CASE WHEN ${hasExpected} THEN ${expected}::date ELSE expected_delivery_at END,updated_at=now() WHERE id=${id} AND (NOT ${hasReceived} OR quantity_ordered>=${received}) RETURNING *`;
   if(!row){const [existing]=await sql`SELECT id FROM supplier_restocks WHERE id=${id}`;return existing?res.status(400).json({error:'Received quantity cannot exceed quantity ordered.'}):res.status(404).json({error:'Restock record not found.'});}return res.status(200).json({restock:row});
  }
  res.setHeader('Allow','GET, POST, PATCH');return res.status(405).json({error:'Method not allowed.'});
 }catch(error){console.error('Admin restocks error:',error);return res.status(500).json({error:'Unable to manage supplier restocks.'});}
}