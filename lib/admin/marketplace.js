import { sql } from '../db.js';
import { requireAdmin } from '../adminAuth.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(!requireAdmin(req,res)) return;
  try {
    if(req.method==='GET') {
      const plans=await sql`SELECT code,name,product_limit,fee_kes,billing_type,duration_days,active FROM marketplace_listing_packages ORDER BY fee_kes,product_limit`;
      const sellers=await sql`SELECT s.id,s.display_name,s.phone,s.email,s.bio,s.status,s.terms_version,s.terms_accepted_at,s.created_at,COUNT(DISTINCT p.id)::int AS product_count,COUNT(DISTINCT lp.id)::int AS payment_count FROM marketplace_sellers s LEFT JOIN products p ON p.seller_id=s.id LEFT JOIN marketplace_listing_payments lp ON lp.seller_id=s.id GROUP BY s.id ORDER BY s.created_at DESC`;
      const payments=await sql`SELECT lp.id,lp.seller_id,s.display_name,lp.package_code,p.name AS package_name,p.product_limit,p.billing_type,p.duration_days,lp.amount_kes,lp.payment_status,lp.payment_reference,lp.verified_at,lp.created_at,lp.product_ids FROM marketplace_listing_payments lp JOIN marketplace_sellers s ON s.id=lp.seller_id JOIN marketplace_listing_packages p ON p.code=lp.package_code ORDER BY lp.created_at DESC LIMIT 200`;
      const products=await sql`SELECT p.id,p.seller_id,s.display_name AS seller_name,p.name,p.category,CASE WHEN p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW() THEN p.price_kes ELSE COALESCE(p.original_price_kes,p.price_kes) END AS price_kes,p.price_kes AS promotion_price_kes,p.original_price_kes,p.promotion_starts_at,p.promotion_ends_at,(p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW()) AS promotion_active,p.image_url,p.listing_status,p.listing_payment_status,p.listing_review_note,p.created_at FROM products p JOIN marketplace_sellers s ON s.id=p.seller_id ORDER BY p.created_at DESC LIMIT 200`;
      const ledger=await sql`SELECT l.id,l.order_id,o.order_number,l.seller_id,COALESCE(s.display_name,'Platform-owned listing') AS seller_name,l.gross_sales_kes,l.commission_kes,l.seller_amount_kes,l.payout_status,l.created_at FROM marketplace_commission_ledger l JOIN orders o ON o.id=l.order_id LEFT JOIN marketplace_sellers s ON s.id=l.seller_id ORDER BY l.created_at DESC LIMIT 300`;
      const sellerOrders=await sql`SELECT so.id,so.order_id,o.order_number,s.display_name AS seller_name,so.status AS seller_status,o.status AS order_status,o.payment_status,o.customer_name,o.phone,o.created_at FROM marketplace_seller_orders so JOIN orders o ON o.id=so.order_id JOIN marketplace_sellers s ON s.id=so.seller_id ORDER BY o.created_at DESC LIMIT 300`;
      const payouts=await sql`SELECT r.id,r.seller_id,s.display_name,r.amount_kes,r.phone,r.status,r.admin_note,r.payment_reference,r.created_at FROM marketplace_payout_requests r JOIN marketplace_sellers s ON s.id=r.seller_id ORDER BY r.created_at DESC LIMIT 200`;
      const [totals]=await sql`SELECT COALESCE(SUM(commission_kes),0)::int AS commission_total,COALESCE(SUM(gross_sales_kes),0)::int AS marketplace_sales,COUNT(*)::int AS commission_entries FROM marketplace_commission_ledger`;
      return res.status(200).json({sellers,payments,products,ledger,sellerOrders,payouts,totals,plans});
    }
    if(req.method!=='PATCH') {res.setHeader('Allow','GET, PATCH');return res.status(405).json({error:'Method not allowed.'});}
    const b=req.body||{},action=String(b.action||'');
    if(action==='update-listing-plan') {
      const code=String(b.code||''), fee=Number(b.fee_kes), active=b.active!==false;
      if(!['per_product','weekly','monthly','yearly'].includes(code)||!Number.isSafeInteger(fee)||fee<0||fee>10000000) return res.status(400).json({error:'Enter a valid listing plan price.'});
      const [plan]=await sql`UPDATE marketplace_listing_packages SET fee_kes=${fee},active=${active} WHERE code=${code} RETURNING code,name,fee_kes,active`;
      if(!plan)return res.status(404).json({error:'Listing plan not found.'});
      return res.status(200).json({plan});
    }
    if(action==='seller-status') {
      const id=Number(b.seller_id),status=String(b.status||'');
      if(!Number.isSafeInteger(id)||id<1||!['approved','rejected','suspended'].includes(status)) return res.status(400).json({error:'Invalid seller decision.'});
      const [seller]=await sql`UPDATE marketplace_sellers SET status=${status},updated_at=NOW() WHERE id=${id} RETURNING id,display_name,status`;
      if(!seller)return res.status(404).json({error:'Seller not found.'});
      return res.status(200).json({seller});
    }
    if(action==='verify-listing-payment') {
      const id=Number(b.payment_id),status=String(b.status||'');
      if(!Number.isSafeInteger(id)||id<1||!['paid','failed'].includes(status))return res.status(400).json({error:'Invalid listing payment decision.'});
      if(status==='paid'&&String(b.payment_reference||'').trim().length<6)return res.status(400).json({error:'A payment reference must be recorded before verifying payment.'});
      const [payment]=await sql`UPDATE marketplace_listing_payments lp SET payment_status=${status},verified_by_admin=TRUE,verified_at=NOW(),admin_note=${String(b.note||'').trim().slice(0,500)} WHERE lp.id=${id} AND lp.payment_status<>'paid' AND (lp.payment_status<>'pending' OR lp.payment_reference IS NOT NULL) RETURNING lp.id,lp.seller_id,lp.package_code,lp.amount_kes,lp.payment_status`;
      if(!payment)return res.status(404).json({error:'Payment not found or already verified.'});
      if(status==='paid') {
        const [plan]=await sql`SELECT billing_type,duration_days FROM marketplace_listing_packages WHERE code=${payment.package_code}`;
        if(plan?.billing_type==='subscription') {
          const [current]=await sql`SELECT GREATEST(NOW(),COALESCE(MAX(expires_at),NOW())) AS starts_at FROM marketplace_seller_subscriptions WHERE seller_id=${payment.seller_id} AND status='active' AND expires_at>NOW()`;
          const duration=Number(plan.duration_days||0);
          if(!duration)return res.status(409).json({error:'Subscription plan duration is not configured.'});
          await sql`INSERT INTO marketplace_seller_subscriptions(seller_id,payment_id,plan_code,amount_kes,started_at,expires_at) VALUES(${payment.seller_id},${payment.id},${payment.package_code},${payment.amount_kes},${current.starts_at},${current.starts_at} + (${duration} * INTERVAL '1 day'))`;
          await sql`UPDATE products SET active=TRUE WHERE seller_id=${payment.seller_id} AND listing_plan_type='subscription' AND listing_status='approved'`;
        }
      }
      return res.status(200).json({payment});
    }
    if(action==='product-decision') {
      const id=Number(b.product_id),status=String(b.status||''),note=String(b.note||'').trim().slice(0,500);
      if(!Number.isSafeInteger(id)||id<1||!['approved','rejected','suspended'].includes(status))return res.status(400).json({error:'Invalid product decision.'});
      const [product]=await sql`UPDATE products p SET listing_status=${status},listing_review_note=${note},active=(${status}='approved' AND (p.listing_plan_type='one_time' OR EXISTS (SELECT 1 FROM marketplace_seller_subscriptions ss WHERE ss.seller_id=p.seller_id AND ss.status='active' AND ss.expires_at>NOW()))),updated_at=NOW() FROM marketplace_sellers s WHERE p.id=${id} AND p.seller_id=s.id AND s.status='approved' AND p.listing_payment_status='paid' RETURNING p.id,p.name,p.listing_status,p.active`;
      if(!product)return res.status(404).json({error:'Seller product not found.'});
      return res.status(200).json({product});
    }
    if(action==='payout-decision') {
      const id=Number(b.payout_id),status=String(b.status||''),reference=String(b.payment_reference||'').trim().slice(0,120),note=String(b.note||'').trim().slice(0,500);
      if(!Number.isSafeInteger(id)||id<1||!['approved','paid','rejected'].includes(status))return res.status(400).json({error:'Invalid payout decision.'});
      const [request]=await sql`SELECT id,seller_id,amount_kes,status FROM marketplace_payout_requests WHERE id=${id}`;
      if(!request)return res.status(404).json({error:'Payout request not found.'});
      if(request.status==='paid')return res.status(409).json({error:'A completed payout cannot be changed.'});
      if(status==='paid'&&request.status==='rejected')return res.status(409).json({error:'A rejected payout request cannot be paid. Ask the seller to submit a new request.'});
      if(status==='paid'&&reference.length<4)return res.status(400).json({error:'Enter the M-Pesa payout transaction reference.'});
      if(status==='paid') {
        const [balance]=await sql`SELECT COALESCE(SUM(seller_amount_kes),0)::int AS available FROM marketplace_commission_ledger WHERE seller_id=${request.seller_id} AND payout_status='requested'`;
        if(Number(balance.available)!==Number(request.amount_kes))return res.status(409).json({error:'The reserved commission balance does not match this payout request. Review the ledger before paying.'});
        await sql`UPDATE marketplace_commission_ledger SET payout_status='paid',payout_paid_at=NOW(),payout_reference=${reference} WHERE seller_id=${request.seller_id} AND payout_status='requested'`;
      }
      if(status==='rejected') await sql`UPDATE marketplace_commission_ledger SET payout_status='eligible' WHERE seller_id=${request.seller_id} AND payout_status='requested'`;
      const [updated]=await sql`UPDATE marketplace_payout_requests SET status=${status},payment_reference=${reference||null},admin_note=${note},updated_at=NOW() WHERE id=${id} RETURNING id,seller_id,amount_kes,status,payment_reference`;
      return res.status(200).json({request:updated});
    }
    return res.status(400).json({error:'Unknown marketplace administration action.'});
  } catch(error) {
    console.error('Marketplace admin API error:',error);
    return res.status(500).json({error:'Unable to manage marketplace records right now.'});
  }
}
