import { sql } from '../lib/db.js';
import { requireAdmin } from '../lib/adminAuth.js';
const clean=(value,max=500)=>String(value??'').trim().slice(0,max);
const validDate=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');if(!requireAdmin(req,res))return;
 try{
  if(req.method==='GET'){
   const quotations=await sql`SELECT id,product_id,variant_id,product_name,variant_label,supplier_name,quantity_quoted,unit_price_kes,delivery_fee_kes,quoted_at,valid_until,status,notes,decision_notes,decided_at,created_at FROM supplier_quotations ORDER BY quoted_at DESC,created_at DESC LIMIT 500`;
   return res.status(200).json({quotations});
  }
  if(req.method==='POST'){
   const b=req.body||{},pid=Number(b.product_id),vid=b.variant_id==null||b.variant_id===''?null:Number(b.variant_id),name=clean(b.product_name,140),variant=clean(b.variant_label,80),supplier=clean(b.supplier_name,140),quantity=Number(b.quantity_quoted),unit=Number(b.unit_price_kes),delivery=b.delivery_fee_kes==null||b.delivery_fee_kes===''?0:Number(b.delivery_fee_kes),quoted=clean(b.quoted_at,10),valid=b.valid_until==null||b.valid_until===''?null:clean(b.valid_until,10),status='received',notes=clean(b.notes,1000);
   if(!Number.isSafeInteger(pid)||pid<1||!name||!supplier||!Number.isSafeInteger(quantity)||quantity<1||quantity>100000||!Number.isSafeInteger(unit)||unit<0||!Number.isSafeInteger(delivery)||delivery<0||!validDate(quoted)||(valid!==null&&!validDate(valid))||(valid!==null&&valid<quoted)||(vid!==null&&(!Number.isSafeInteger(vid)||vid<1)))return res.status(400).json({error:'Enter a product, supplier, valid quantity, prices and quotation dates.'});
   if(vid!==null){const [match]=await sql`SELECT id FROM product_variants WHERE id=${vid} AND product_id=${pid}`;if(!match)return res.status(400).json({error:'The selected size and colour does not belong to this product.'});}
   const [quotation]=await sql`INSERT INTO supplier_quotations(product_id,variant_id,product_name,variant_label,supplier_name,quantity_quoted,unit_price_kes,delivery_fee_kes,quoted_at,valid_until,status,notes) VALUES(${pid},${vid},${name},${variant},${supplier},${quantity},${unit},${delivery},${quoted}::date,${valid}::date,${status},${notes}) RETURNING id,product_id,variant_id,product_name,variant_label,supplier_name,quantity_quoted,unit_price_kes,delivery_fee_kes,quoted_at,valid_until,status,notes,created_at`;
   return res.status(201).json({quotation});
  }
  if(req.method==='PATCH'){
   const b=req.body||{},id=Number(b.id),status=clean(b.status,12),reason=clean(b.decision_notes,1000);
   if(!Number.isSafeInteger(id)||id<1||!['accepted','declined'].includes(status)||!reason)return res.status(400).json({error:'Choose accepted or declined and provide a decision reason.'});
   const [quotation]=await sql`UPDATE supplier_quotations SET status=${status},decision_notes=${reason},decided_at=now() WHERE id=${id} AND status='received' AND (valid_until IS NULL OR valid_until>=CURRENT_DATE) RETURNING id,status,decision_notes,decided_at`;
   if(!quotation)return res.status(409).json({error:'This quotation is expired, already decided, or no longer available for a decision.'});
   return res.status(200).json({quotation});
  }
  res.setHeader('Allow','GET, POST, PATCH');return res.status(405).json({error:'Method not allowed.'});
 }catch(error){console.error('Admin quotations error:',error);return res.status(500).json({error:'Unable to manage supplier quotations.'});}
}
