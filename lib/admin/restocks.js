import { sql } from '../lib/db.js';
import { requireAdmin } from '../lib/adminAuth.js';
const clean=(v,max=500)=>String(v??'').trim().slice(0,max);
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');if(!requireAdmin(req,res))return;
 try{
  if(req.method==='GET'){const restocks=await sql`SELECT id,product_id,variant_id,product_name,variant_label,supplier_name,quantity_ordered,quantity_received,unit_cost_kes,notes,ordered_at,updated_at FROM supplier_restocks ORDER BY (quantity_ordered-quantity_received)>0 DESC,ordered_at DESC LIMIT 300`;return res.status(200).json({restocks});}
  if(req.method==='POST'){
   const b=req.body||{},pid=b.product_id==null?null:Number(b.product_id),vid=b.variant_id==null?null:Number(b.variant_id),name=clean(b.product_name,140),supplier=clean(b.supplier_name,140),label=clean(b.variant_label,80),ordered=Number(b.quantity_ordered),received=Number(b.quantity_received??0),cost=b.unit_cost_kes==null||b.unit_cost_kes===''?null:Number(b.unit_cost_kes);
   if(!name||!Number.isSafeInteger(ordered)||ordered<1||ordered>100000||!Number.isSafeInteger(received)||received<0||received>ordered||(pid!==null&&(!Number.isSafeInteger(pid)||pid<1))||(vid!==null&&(!Number.isSafeInteger(vid)||vid<1))||(cost!==null&&(!Number.isSafeInteger(cost)||cost<0)))return res.status(400).json({error:'Enter a product, valid quantities and a non-negative unit cost.'});
   const [row]=await sql`INSERT INTO supplier_restocks(product_id,variant_id,product_name,variant_label,supplier_name,quantity_ordered,quantity_received,unit_cost_kes,notes) VALUES(${pid},${vid},${name},${label},${supplier},${ordered},${received},${cost},${clean(b.notes,1000)}) RETURNING *`;return res.status(201).json({restock:row});
  }
  if(req.method==='PATCH'){
   const b=req.body||{},id=Number(b.id),received=Number(b.quantity_received);if(!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(received)||received<0)return res.status(400).json({error:'A valid record and received quantity are required.'});
   const [row]=await sql`UPDATE supplier_restocks SET quantity_received=${received},updated_at=now() WHERE id=${id} AND quantity_ordered>=${received} RETURNING *`;
   if(!row){const [existing]=await sql`SELECT id FROM supplier_restocks WHERE id=${id}`;return existing?res.status(400).json({error:'Received quantity cannot exceed quantity ordered.'}):res.status(404).json({error:'Restock record not found.'});}return res.status(200).json({restock:row});
  }
  res.setHeader('Allow','GET, POST, PATCH');return res.status(405).json({error:'Method not allowed.'});
 }catch(error){console.error('Admin restocks error:',error);return res.status(500).json({error:'Unable to manage supplier restocks.'});}
}