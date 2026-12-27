import { sql } from '../lib/db.js';
import { requireAdmin } from '../lib/adminAuth.js';
const clean=(value,max=500)=>String(value??'').trim().slice(0,max);
const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');if(!requireAdmin(req,res))return;
 try{
  if(req.method==='GET'){
   const invoices=await sql`SELECT i.id,i.restock_id,i.supplier_name,i.invoice_number,i.invoice_date,i.due_date,i.amount_kes,i.amount_paid_kes,i.notes,i.created_at,COALESCE((SELECT json_agg(json_build_object('id',p.id,'amount_kes',p.amount_kes,'paid_at',p.paid_at,'method',p.method,'reference',p.reference,'notes',p.notes,'created_at',p.created_at) ORDER BY p.paid_at DESC,p.id DESC) FROM supplier_invoice_payments p WHERE p.invoice_id=i.id),'[]'::json) AS payments FROM supplier_invoices i ORDER BY i.invoice_date DESC,i.created_at DESC LIMIT 500`;
   const [count]=await sql`SELECT COUNT(*)::int AS total_count FROM supplier_invoices`;
   return res.status(200).json({invoices,total_count:Number(count?.total_count||0),truncated:Number(count?.total_count||0)>invoices.length});
  }
  if(req.method==='POST'){
   const b=req.body||{},restockId=Number(b.restock_id),invoiceNumber=clean(b.invoice_number,100),invoiceDate=clean(b.invoice_date,10),dueDate=b.due_date?clean(b.due_date,10):null,amount=Number(b.amount_kes),notes=clean(b.notes,1000);
   if(!Number.isSafeInteger(restockId)||restockId<1||!invoiceNumber||!validDate(invoiceDate)||(dueDate!==null&&(!validDate(dueDate)||dueDate<invoiceDate))||!Number.isSafeInteger(amount)||amount<1)return res.status(400).json({error:'Enter a supplier order, invoice number, valid dates and a positive invoice amount.'});
   const [invoice]=await sql`WITH eligible_order AS (SELECT id,supplier_name FROM supplier_restocks WHERE id=${restockId} AND cancelled_at IS NULL FOR UPDATE) INSERT INTO supplier_invoices(restock_id,supplier_name,invoice_number,invoice_date,due_date,amount_kes,notes) SELECT id,COALESCE(NULLIF(trim(supplier_name),''),'Supplier not specified'),${invoiceNumber},${invoiceDate}::date,${dueDate}::date,${amount},${notes} FROM eligible_order RETURNING id,restock_id,supplier_name,invoice_number,invoice_date,due_date,amount_kes,notes,created_at`;
   if(!invoice){const [order]=await sql`SELECT id,cancelled_at FROM supplier_restocks WHERE id=${restockId}`;if(!order)return res.status(404).json({error:'Supplier order not found.'});return res.status(409).json({error:'An invoice cannot be attached to a cancelled supplier order.'});}
   return res.status(201).json({invoice});
  }
  if(req.method==='PATCH'){
   const b=req.body||{},invoiceId=Number(b.invoice_id),amount=Number(b.amount_kes),paidAt=clean(b.paid_at,10),method=clean(b.method,20),reference=clean(b.reference,120),notes=clean(b.notes,500);
   if(b.action!=='payment'||!Number.isSafeInteger(invoiceId)||invoiceId<1||!Number.isSafeInteger(amount)||amount<1||!validDate(paidAt)||!['cash','bank_transfer','cheque','other'].includes(method))return res.status(400).json({error:'Enter a valid payment amount, date and manual payment method.'});
   const [payment]=await sql`WITH updated AS (UPDATE supplier_invoices SET amount_paid_kes=amount_paid_kes+${amount},updated_at=now() WHERE id=${invoiceId} AND amount_paid_kes+${amount}<=amount_kes RETURNING id), inserted AS (INSERT INTO supplier_invoice_payments(invoice_id,amount_kes,paid_at,method,reference,notes) SELECT id,${amount},${paidAt}::date,${method},${reference},${notes} FROM updated RETURNING *) SELECT * FROM inserted`;
   if(!payment){const [invoice]=await sql`SELECT id,amount_kes,amount_paid_kes FROM supplier_invoices WHERE id=${invoiceId}`;if(!invoice)return res.status(404).json({error:'Supplier invoice not found.'});return res.status(409).json({error:'This payment exceeds the remaining invoice balance of KSh '+Math.max(0,Number(invoice.amount_kes)-Number(invoice.amount_paid_kes)).toLocaleString('en-KE')+'.'});}
   return res.status(201).json({payment});
  }
  res.setHeader('Allow','GET, POST, PATCH');return res.status(405).json({error:'Method not allowed.'});
 }catch(error){if(error?.code==='23505')return res.status(409).json({error:'That invoice number is already recorded for this supplier.'});console.error('Admin supplier invoices error:',error);return res.status(500).json({error:'Unable to manage supplier invoices.'});}
}
