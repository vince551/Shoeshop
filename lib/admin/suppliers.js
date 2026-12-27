import { sql } from '../lib/db.js';
import { requireAdmin } from '../lib/adminAuth.js';
const clean=(value,max)=>String(value??'').trim().slice(0,max);
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');if(!requireAdmin(req,res))return;
 try{
  if(req.method==='GET'){const suppliers=await sql`SELECT id,supplier_name,phone,email,contact_person,address,notes,created_at,updated_at FROM supplier_contacts ORDER BY lower(supplier_name) ASC`;return res.status(200).json({suppliers});}
  if(req.method==='POST'){
   const b=req.body||{},name=clean(b.supplier_name,140),phone=clean(b.phone,40),email=clean(b.email,254),person=clean(b.contact_person,140),address=clean(b.address,500),notes=clean(b.notes,1000);
   if(!name||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email===''))return res.status(400).json({error:'Enter a supplier name and a valid email address.'});
   const [supplier]=await sql`INSERT INTO supplier_contacts(supplier_name,phone,email,contact_person,address,notes) VALUES(${name},${phone},${email},${person},${address},${notes}) ON CONFLICT(lower(trim(supplier_name))) DO UPDATE SET supplier_name=EXCLUDED.supplier_name,phone=EXCLUDED.phone,email=EXCLUDED.email,contact_person=EXCLUDED.contact_person,address=EXCLUDED.address,notes=EXCLUDED.notes,updated_at=now() RETURNING id,supplier_name,phone,email,contact_person,address,notes,created_at,updated_at`;
   return res.status(200).json({supplier});
  }
  res.setHeader('Allow','GET, POST');return res.status(405).json({error:'Method not allowed.'});
 }catch(error){console.error('Admin suppliers error:',error);return res.status(500).json({error:'Unable to manage supplier contacts.'});}
}
