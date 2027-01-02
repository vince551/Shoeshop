import { sql } from '../db.js';
import { requireAdmin } from '../adminAuth.js';

async function recordAudit(action, entityType, entityId, label, details = {}) {
  try {
    const actor = String(process.env.ADMIN_EMAIL || 'Administrator').trim().slice(0, 254);
    await sql`INSERT INTO marketplace_admin_audit_log
      (actor, action, entity_type, entity_id, entity_label, details)
      VALUES (${actor}, ${action}, ${entityType}, ${entityId}, ${String(label || '').slice(0, 180)}, ${JSON.stringify(details)}::jsonb)`;
  } catch (error) {
    console.error('Marketplace audit log write failed:', error);
  }
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(!requireAdmin(req,res)) return;
  try {
    if(req.method==='GET') {
      const campaigns=await sql`SELECT c.id,c.name,c.description,c.starts_at,c.ends_at,c.status,c.minimum_discount_percent,c.maximum_discount_percent,c.seller_nominations_open,c.created_at,
        COUNT(cp.id)::int AS nomination_count,COUNT(cp.id) FILTER (WHERE cp.status='pending')::int AS pending_count,COUNT(cp.id) FILTER (WHERE cp.status='approved')::int AS approved_count
        FROM marketplace_campaigns c LEFT JOIN marketplace_campaign_products cp ON cp.campaign_id=c.id
        GROUP BY c.id ORDER BY c.starts_at DESC,c.id DESC`;
      const campaignProducts=await sql`SELECT cp.id,cp.campaign_id,cp.product_id,cp.seller_id,cp.discount_percent,cp.status,cp.created_at,cp.reviewed_at,c.name AS campaign_name,c.starts_at,c.ends_at,p.name AS product_name,p.slug,p.price_kes,p.original_price_kes,p.image_url,s.display_name AS seller_name
        FROM marketplace_campaign_products cp JOIN marketplace_campaigns c ON c.id=cp.campaign_id JOIN products p ON p.id=cp.product_id JOIN marketplace_sellers s ON s.id=cp.seller_id
        ORDER BY CASE WHEN cp.status='pending' THEN 0 ELSE 1 END,cp.created_at DESC LIMIT 300`;
      const plans=await sql`SELECT code,name,product_limit,fee_kes,billing_type,duration_days,active,offer_percent,offer_starts_at,offer_ends_at,CASE WHEN offer_percent>0 AND offer_starts_at<=NOW() AND offer_ends_at>NOW() THEN ROUND(fee_kes*(100-offer_percent)/100.0)::int ELSE fee_kes END AS effective_fee_kes,(offer_percent>0 AND offer_starts_at<=NOW() AND offer_ends_at>NOW()) AS offer_active FROM marketplace_listing_packages ORDER BY fee_kes,product_limit`;
      const sellers=await sql`SELECT s.id,s.display_name,s.phone,s.mpesa_number,s.payment_details,s.pending_payment_details,s.payment_details_status,s.email,s.bio,s.status,s.terms_version,s.terms_accepted_at,s.created_at,COUNT(DISTINCT p.id)::int AS product_count,COUNT(DISTINCT lp.id)::int AS payment_count FROM marketplace_sellers s LEFT JOIN products p ON p.seller_id=s.id LEFT JOIN marketplace_listing_payments lp ON lp.seller_id=s.id GROUP BY s.id ORDER BY s.created_at DESC`;
      const payments=await sql`SELECT lp.id,lp.seller_id,s.display_name,lp.package_code,p.name AS package_name,p.product_limit,p.billing_type,p.duration_days,lp.amount_kes,lp.payment_status,lp.payment_reference,lp.verified_at,lp.created_at,lp.product_ids FROM marketplace_listing_payments lp JOIN marketplace_sellers s ON s.id=lp.seller_id JOIN marketplace_listing_packages p ON p.code=lp.package_code ORDER BY lp.created_at DESC LIMIT 200`;
      const products=await sql`SELECT p.id,p.seller_id,s.display_name AS seller_name,p.name,p.category,CASE WHEN p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW() THEN p.price_kes ELSE COALESCE(p.original_price_kes,p.price_kes) END AS price_kes,p.price_kes AS promotion_price_kes,p.original_price_kes,p.promotion_starts_at,p.promotion_ends_at,(p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW()) AS promotion_active,p.image_url,p.stock_quantity,CASE WHEN EXISTS(SELECT 1 FROM product_variants v WHERE v.product_id=p.id) THEN (SELECT COALESCE(SUM(v.stock_quantity),0)::int FROM product_variants v WHERE v.product_id=p.id) ELSE NULL END AS variant_stock_quantity,p.listing_status,p.listing_payment_status,p.listing_review_note,p.created_at FROM products p JOIN marketplace_sellers s ON s.id=p.seller_id ORDER BY p.created_at DESC LIMIT 200`;
      const sellerOrders=await sql`SELECT so.id,so.order_id,o.order_number,s.display_name AS seller_name,s.mpesa_number,so.status AS seller_status,so.payment_status,so.payment_reference,so.payment_confirmed_at,so.refund_reference,so.refunded_at,so.refund_note,so.delivery_method,so.delivery_fee_kes,so.delivery_area,so.delivery_note,so.courier_name,so.tracking_reference,so.dispatched_at,so.delivered_at,so.collection_instructions,o.status AS order_status,o.customer_name,o.phone,o.created_at,COALESCE((s.delivery_settings->>'estimated_days_max')::int,3) AS estimated_days_max,(o.created_at + (COALESCE((s.delivery_settings->>'estimated_days_max')::int,3) * INTERVAL '1 day') < NOW() AND so.status NOT IN ('delivered','cancelled')) AS delivery_delayed FROM marketplace_seller_orders so JOIN orders o ON o.id=so.order_id JOIN marketplace_sellers s ON s.id=so.seller_id ORDER BY o.created_at DESC LIMIT 300`;
      const adminNotifications=await sql`SELECT id,notification_type,title,message,entity_type,entity_id,read_at,created_at FROM marketplace_admin_notifications WHERE cleared_at IS NULL ORDER BY created_at DESC LIMIT 100`;
      const escalatedConversations=await sql`SELECT c.id,c.status,c.escalation_reason,c.escalated_at,c.last_message_at,c.customer_user_id,p.name AS product_name,p.slug AS product_slug,s.display_name AS seller_name,o.customer_name,o.phone,
        COALESCE((SELECT json_agg(json_build_object('id',m.id,'sender_role',m.sender_role,'body',m.body,'created_at',m.created_at) ORDER BY m.created_at,m.id) FROM marketplace_messages m WHERE m.conversation_id=c.id),'[]'::json) AS messages
        FROM marketplace_conversations c JOIN products p ON p.id=c.product_id JOIN marketplace_sellers s ON s.id=c.seller_id
        LEFT JOIN LATERAL (SELECT customer_name,phone FROM orders o WHERE o.customer_user_id::text=c.customer_user_id ORDER BY o.created_at DESC LIMIT 1) o ON TRUE
        WHERE c.status='escalated' ORDER BY c.escalated_at DESC,c.id DESC LIMIT 100`;
      const reviews=await sql`SELECT r.id,r.product_id,r.order_id,r.customer_user_id,r.customer_name,r.rating,r.review_title,r.review_body,r.status,r.moderation_note,r.created_at,p.name AS product_name,p.slug,o.order_number FROM product_reviews r JOIN products p ON p.id=r.product_id JOIN orders o ON o.id=r.order_id ORDER BY CASE WHEN r.status='pending' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 300`;
      let auditLog=[];
      try {
        auditLog=await sql`SELECT id,actor,action,entity_type,entity_id,entity_label,details,created_at FROM marketplace_admin_audit_log ORDER BY created_at DESC,id DESC LIMIT 100`;
      } catch(error) {
        console.warn('Marketplace audit table is not installed yet:',error?.message||error);
      }
      const [adminNotificationCount]=await sql`SELECT COUNT(*)::int AS unread_count FROM marketplace_admin_notifications WHERE cleared_at IS NULL AND read_at IS NULL`;
      const [totals]=await sql`
        SELECT COALESCE(SUM(oi.line_total_kes) FILTER (WHERE so.payment_status='paid'),0)::int AS marketplace_sales,
          COUNT(DISTINCT so.id) FILTER (WHERE so.payment_status='paid')::int AS paid_seller_orders,
          COUNT(DISTINCT so.id) FILTER (WHERE so.payment_status='pending')::int AS awaiting_payment
        FROM marketplace_seller_orders so
        JOIN orders o ON o.id=so.order_id
        JOIN order_items oi ON oi.order_id=o.id
        JOIN products p ON p.id=oi.product_id AND p.seller_id=so.seller_id
      `;
      const salesTrend=await sql`
        WITH months AS (
          SELECT generate_series(date_trunc('month',NOW())-INTERVAL '5 months',date_trunc('month',NOW()),INTERVAL '1 month') AS month_start
        ), paid AS (
          SELECT date_trunc('month',o.created_at) AS month_start,
            COALESCE(SUM(oi.line_total_kes),0)::int AS revenue_kes,
            COUNT(DISTINCT so.id)::int AS paid_orders
          FROM marketplace_seller_orders so
          JOIN orders o ON o.id=so.order_id
          JOIN order_items oi ON oi.order_id=o.id
          JOIN products p ON p.id=oi.product_id AND p.seller_id=so.seller_id
          WHERE so.payment_status='paid' AND o.created_at>=date_trunc('month',NOW())-INTERVAL '5 months'
          GROUP BY 1
        )
        SELECT to_char(months.month_start,'Mon') AS month,
          COALESCE(paid.revenue_kes,0)::int AS revenue_kes,
          COALESCE(paid.paid_orders,0)::int AS paid_orders
        FROM months LEFT JOIN paid USING(month_start) ORDER BY months.month_start
      `;
      const [subscriptionHealthRows, expiringSubscriptions, payoutRequests, commissionRows] = await Promise.all([
        sql`SELECT
          COUNT(*) FILTER (WHERE status='active' AND expires_at>NOW())::int AS active,
          COUNT(*) FILTER (WHERE status='active' AND expires_at>NOW() AND expires_at<=NOW()+INTERVAL '7 days')::int AS expiring_7_days,
          COUNT(*) FILTER (WHERE status='active' AND expires_at<=NOW())::int AS expired_not_closed
          FROM marketplace_seller_subscriptions`,
        sql`SELECT sub.id,sub.seller_id,s.display_name,sub.plan_code,sub.amount_kes,sub.status,sub.expires_at
          FROM marketplace_seller_subscriptions sub
          JOIN marketplace_sellers s ON s.id=sub.seller_id
          WHERE sub.status='active' AND sub.expires_at<=NOW()+INTERVAL '14 days'
          ORDER BY sub.expires_at ASC LIMIT 8`,
        sql`SELECT pr.id,pr.seller_id,s.display_name,pr.amount_kes,pr.phone,pr.status,pr.payment_reference,pr.created_at
          FROM marketplace_payout_requests pr
          JOIN marketplace_sellers s ON s.id=pr.seller_id
          WHERE pr.status IN ('pending','approved')
          ORDER BY CASE WHEN pr.status='pending' THEN 0 ELSE 1 END,pr.created_at ASC LIMIT 12`,
        sql`SELECT
          COUNT(*) FILTER (WHERE payout_status='held')::int AS held_count,
          COALESCE(SUM(seller_amount_kes) FILTER (WHERE payout_status='held'),0)::int AS held_amount,
          COUNT(*) FILTER (WHERE payout_status='eligible')::int AS eligible_count,
          COALESCE(SUM(seller_amount_kes) FILTER (WHERE payout_status='eligible'),0)::int AS eligible_amount,
          COUNT(*) FILTER (WHERE payout_status IN ('requested','approved'))::int AS in_payout_count,
          COALESCE(SUM(seller_amount_kes) FILTER (WHERE payout_status IN ('requested','approved')),0)::int AS in_payout_amount,
          COALESCE(SUM(commission_kes) FILTER (WHERE payout_status NOT IN ('refunded','disputed')),0)::int AS commission_earned
          FROM marketplace_commission_ledger`
      ]);
      const subscriptionHealth=subscriptionHealthRows[0]||{};
      const commissionSummary=commissionRows[0]||{};
      return res.status(200).json({sellers,payments,products,sellerOrders,totals,salesTrend,plans,reviews,campaigns,campaignProducts,adminNotifications,adminNotificationCount:adminNotificationCount?.unread_count||0,auditLog,escalatedConversations,subscriptionHealth,expiringSubscriptions,payoutRequests,commissionSummary});
    }
    if(req.method!=='PATCH') {res.setHeader('Allow','GET, PATCH');return res.status(405).json({error:'Method not allowed.'});}
    const b=req.body||{},action=String(b.action||'');
    if(action==='create-campaign') {
      const name=String(b.name||'').trim(),description=String(b.description||'').trim().slice(0,1000);
      const start=new Date(b.starts_at),end=new Date(b.ends_at),min=Number(b.minimum_discount_percent||5),max=Number(b.maximum_discount_percent||70);
      if(name.length<3||name.length>100||Number.isNaN(start.getTime())||Number.isNaN(end.getTime())||end<=start||!Number.isInteger(min)||!Number.isInteger(max)||min<1||max>90||max<min)
        return res.status(400).json({error:'Enter a campaign name, valid dates and a valid discount range.'});
      const [campaign]=await sql`INSERT INTO marketplace_campaigns(name,description,starts_at,ends_at,status,minimum_discount_percent,maximum_discount_percent,seller_nominations_open)
        VALUES(${name},${description},${start},${end},'draft',${min},${max},TRUE)
        RETURNING id,name,description,starts_at,ends_at,status,minimum_discount_percent,maximum_discount_percent,seller_nominations_open`;
      await recordAudit('campaign_created','campaign',campaign.id,campaign.name,{starts_at:start.toISOString(),ends_at:end.toISOString(),minimum_discount_percent:min,maximum_discount_percent:max});
      return res.status(201).json({campaign,message:'Campaign created as a draft. Activate it when ready.'});
    }
    if(action==='update-campaign') {
      const id=Number(b.campaign_id),name=String(b.name||'').trim(),description=String(b.description||'').trim().slice(0,1000),status=String(b.status||'draft');
      const start=new Date(b.starts_at),end=new Date(b.ends_at),min=Number(b.minimum_discount_percent),max=Number(b.maximum_discount_percent);
      if(!Number.isSafeInteger(id)||id<1||name.length<3||name.length>100||!['draft','active','paused','ended'].includes(status)||Number.isNaN(start.getTime())||Number.isNaN(end.getTime())||end<=start||!Number.isInteger(min)||!Number.isInteger(max)||min<1||max>90||max<min)
        return res.status(400).json({error:'Enter valid campaign details.'});
      const [campaign]=await sql`UPDATE marketplace_campaigns SET name=${name},description=${description},starts_at=${start},ends_at=${end},status=${status},minimum_discount_percent=${min},maximum_discount_percent=${max},seller_nominations_open=${b.seller_nominations_open!==false},updated_at=NOW() WHERE id=${id} RETURNING id,name,status,starts_at,ends_at,seller_nominations_open`;
      if(!campaign)return res.status(404).json({error:'Campaign not found.'});
      await recordAudit('campaign_updated','campaign',campaign.id,campaign.name,{status,starts_at:start.toISOString(),ends_at:end.toISOString(),seller_nominations_open:campaign.seller_nominations_open});
      return res.status(200).json({campaign});
    }
    if(action==='campaign-product-decision') {
      const id=Number(b.campaign_product_id),status=String(b.status||'');
      if(!Number.isSafeInteger(id)||id<1||!['approved','rejected'].includes(status))return res.status(400).json({error:'Choose a valid campaign nomination decision.'});
      const [entry]=await sql`UPDATE marketplace_campaign_products SET status=${status},reviewed_at=NOW(),reviewed_by=${String(process.env.ADMIN_EMAIL||'Administrator').slice(0,254)},updated_at=NOW()
        WHERE id=${id} AND status='pending' RETURNING id,campaign_id,product_id,seller_id,discount_percent,status`;
      if(!entry)return res.status(404).json({error:'Pending campaign nomination not found.'});
      const [meta]=await sql`SELECT c.name,p.name AS product_name,s.display_name AS seller_name FROM marketplace_campaigns c JOIN products p ON p.id=${entry.product_id} JOIN marketplace_sellers s ON s.id=${entry.seller_id} WHERE c.id=${entry.campaign_id}`;
      await recordAudit('campaign_product_'+status,'campaign_product',entry.id,meta?.product_name||'Campaign product',{campaign_id:entry.campaign_id,seller_id:entry.seller_id,discount_percent:entry.discount_percent});
      return res.status(200).json({nomination:entry});
    }
    if(action==='product-review-decision') {
      const id=Number(b.review_id),status=String(b.status||''),note=String(b.note||'').trim().slice(0,500);
      if(!Number.isSafeInteger(id)||id<1||!['approved','rejected'].includes(status))return res.status(400).json({error:'Invalid review decision.'});
      const [review]=await sql`UPDATE product_reviews SET status=${status},moderated_at=NOW(),moderated_by=${String(process.env.ADMIN_EMAIL||'Administrator').slice(0,254)},moderation_note=${note},updated_at=NOW() WHERE id=${id} RETURNING id,product_id,customer_name,rating,status`;
      if(!review)return res.status(404).json({error:'Review not found.'});
      await recordAudit('product_review_'+status,'product_review',review.id,review.customer_name,{product_id:review.product_id,rating:review.rating,note_present:Boolean(note)});
      return res.status(200).json({review});
    }
    if(action==='support-reply') {
      const id=Number(b.conversation_id),message=String(b.message||'').trim().slice(0,2000);
      if(!Number.isSafeInteger(id)||id<1||message.length<1)return res.status(400).json({error:'Choose a conversation and enter a reply.'});
      const [thread]=await sql`SELECT id,status FROM marketplace_conversations WHERE id=${id} AND status='escalated'`;
      if(!thread)return res.status(404).json({error:'Escalated conversation not found.'});
      const actor=String(process.env.ADMIN_EMAIL||'Administrator').trim().slice(0,254);
      await sql`INSERT INTO marketplace_messages(conversation_id,sender_user_id,sender_role,body) VALUES(${id},${'admin:'+actor},'admin',${message})`;
      await sql`UPDATE marketplace_conversations SET last_message_at=NOW(),updated_at=NOW() WHERE id=${id}`;
      await recordAudit('support_reply_sent','conversation',id,'Conversation #'+id,{message_length:message.length});
      return res.status(200).json({message:'Support reply sent.'});
    }
    if(action==='support-resolve') {
      const id=Number(b.conversation_id);
      if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a conversation.'});
      const [thread]=await sql`UPDATE marketplace_conversations SET status='closed',closed_at=NOW(),closed_by_role='admin',updated_at=NOW() WHERE id=${id} AND status='escalated' RETURNING id`;
      if(!thread)return res.status(404).json({error:'Escalated conversation not found.'});
      await recordAudit('support_case_resolved','conversation',id,'Conversation #'+id,{});
      return res.status(200).json({message:'Support case resolved and conversation closed.'});
    }
    if(action==='admin-notification-read'||action==='admin-notification-unread') {
      const id=Number(b.notification_id),read=action==='admin-notification-read';
      if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a valid notification.'});
      const [notification]=await sql`UPDATE marketplace_admin_notifications
        SET read_at=CASE WHEN ${read} THEN COALESCE(read_at,NOW()) ELSE NULL END
        WHERE id=${id} AND cleared_at IS NULL RETURNING id,read_at`;
      if(!notification)return res.status(404).json({error:'Notification not found.'});
      return res.status(200).json({notification});
    }
    if(action==='admin-notification-clear') {
      const id=Number(b.notification_id);
      if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a valid notification.'});
      const [notification]=await sql`UPDATE marketplace_admin_notifications SET cleared_at=NOW()
        WHERE id=${id} AND cleared_at IS NULL RETURNING id`;
      if(!notification)return res.status(404).json({error:'Notification not found.'});
      return res.status(200).json({notification});
    }
    if(action==='admin-notifications-read-all') {
      const [result]=await sql`WITH updated AS (
        UPDATE marketplace_admin_notifications SET read_at=NOW()
        WHERE cleared_at IS NULL AND read_at IS NULL RETURNING id
      ) SELECT COUNT(*)::int AS updated_count FROM updated`;
      return res.status(200).json({updated_count:result.updated_count});
    }
    if(action==='create-listing-plan') {
      const name=String(b.name||'').trim(),fee=Number(b.fee_kes),productLimit=Number(b.product_limit),durationDays=Number(b.duration_days);
      const slug=name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,34);
      if(!slug||name.length>80||!Number.isSafeInteger(fee)||fee<0||fee>10000000||!Number.isSafeInteger(productLimit)||productLimit<1||productLimit>100000||!Number.isSafeInteger(durationDays)||durationDays<1||durationDays>3650)
        return res.status(400).json({error:'Enter a valid plan name, price, product allowance and duration.'});
      const code='custom-'+slug+'-'+Date.now().toString(36);
      const [plan]=await sql`INSERT INTO marketplace_listing_packages(code,name,product_limit,fee_kes,active,billing_type,duration_days,offer_percent)
        VALUES(${code},${name},${productLimit},${fee},TRUE,'subscription',${durationDays},0)
        RETURNING code,name,product_limit,fee_kes,billing_type,duration_days,active,offer_percent,offer_starts_at,offer_ends_at`;
      await recordAudit('listing_plan_created','listing_plan',code,name,{name,fee_kes:fee,product_limit:productLimit,duration_days:durationDays,billing_type:'subscription'});
      return res.status(201).json({plan,message:'Subscription plan created.'});
    }
    if(action==='update-listing-plan') {
      const code=String(b.code||''), name=String(b.name||'').trim(), fee=Number(b.fee_kes), productLimit=Number(b.product_limit), durationDays=Number(b.duration_days), active=b.active!==false, offerPercent=Number(b.offer_percent||0);
      const offerStart=b.offer_starts_at?new Date(b.offer_starts_at):null,offerEnd=b.offer_ends_at?new Date(b.offer_ends_at):null;
      if(!/^[a-z0-9][a-z0-9_-]{1,59}$/.test(code)||!name||name.length>80||!Number.isSafeInteger(fee)||fee<0||fee>10000000||!Number.isSafeInteger(productLimit)||productLimit<1||productLimit>100000||!Number.isSafeInteger(durationDays)||durationDays<1||durationDays>3650) return res.status(400).json({error:'Enter a valid plan name, price, product allowance and duration.'});
      if(!Number.isInteger(offerPercent)||offerPercent<0||offerPercent>90) return res.status(400).json({error:'Offer discount must be between 0% and 90%.'});
      if(offerPercent>0&&(!offerStart||!offerEnd||Number.isNaN(offerStart.getTime())||Number.isNaN(offerEnd.getTime())||offerEnd<=offerStart)) return res.status(400).json({error:'Set a valid start and end date/time for this offer.'});
      const [plan]=await sql`UPDATE marketplace_listing_packages SET name=${name},fee_kes=${fee},product_limit=${productLimit},duration_days=CASE WHEN billing_type='subscription' THEN ${durationDays} ELSE duration_days END,active=${active},offer_percent=${offerPercent},offer_starts_at=${offerPercent?offerStart:null},offer_ends_at=${offerPercent?offerEnd:null} WHERE code=${code} RETURNING code,name,fee_kes,product_limit,duration_days,active,offer_percent,offer_starts_at,offer_ends_at`;
      if(!plan)return res.status(404).json({error:'Listing plan not found.'});
      await recordAudit('listing_plan_updated','listing_plan',code,name,{name,fee_kes:fee,product_limit:productLimit,duration_days:durationDays,active,offer_percent:offerPercent,offer_starts_at:offerPercent?offerStart.toISOString():null,offer_ends_at:offerPercent?offerEnd.toISOString():null});
      return res.status(200).json({plan});
    }
    if(action==='seller-status') {
      const id=Number(b.seller_id),status=String(b.status||'');
      if(!Number.isSafeInteger(id)||id<1||!['approved','rejected','suspended'].includes(status)) return res.status(400).json({error:'Invalid seller decision.'});
      if(status==='approved') {
        const [ready]=await sql`SELECT id FROM marketplace_sellers WHERE id=${id} AND (
          COALESCE(NULLIF(pending_payment_details->>'mpesa_number',''),NULLIF(pending_payment_details->>'pochi_number',''),NULLIF(pending_payment_details->>'till_number',''),NULLIF(pending_payment_details->>'paybill_number',''),NULLIF(pending_payment_details->>'bank_account',''),NULLIF(payment_details->>'mpesa_number',''),NULLIF(payment_details->>'pochi_number',''),NULLIF(payment_details->>'till_number',''),NULLIF(payment_details->>'paybill_number',''),NULLIF(payment_details->>'bank_account','')) IS NOT NULL)`;
        if(!ready)return res.status(409).json({error:'This seller has not supplied a payment method. Ask them to complete their payment details before approval.'});
      }
      const [seller]=await sql`UPDATE marketplace_sellers SET status=${status},payment_details=CASE WHEN ${status}='approved' AND pending_payment_details<>'{}'::jsonb THEN pending_payment_details ELSE payment_details END,payment_details_status=CASE WHEN ${status}='approved' THEN 'approved' ELSE payment_details_status END,pending_payment_details=CASE WHEN ${status}='approved' THEN '{}'::jsonb ELSE pending_payment_details END,mpesa_number=CASE WHEN ${status}='approved' THEN COALESCE(NULLIF(pending_payment_details->>'mpesa_number',''),mpesa_number) ELSE mpesa_number END,updated_at=NOW() WHERE id=${id} RETURNING id,display_name,status,payment_details,payment_details_status`;
      if(!seller)return res.status(404).json({error:'Seller not found.'});
      await recordAudit('seller_status_changed','seller',seller.id,seller.display_name,{status});
      return res.status(200).json({seller});
    }
    if(action==='seller-payment-details-decision') {
      const id=Number(b.seller_id),status=String(b.status||'');
      if(!Number.isSafeInteger(id)||id<1||!['approved','rejected'].includes(status))return res.status(400).json({error:'Invalid seller payment details decision.'});
      const [seller]=await sql`UPDATE marketplace_sellers SET
        payment_details=CASE WHEN ${status}='approved' THEN pending_payment_details ELSE payment_details END,
        mpesa_number=CASE WHEN ${status}='approved' THEN COALESCE(NULLIF(pending_payment_details->>'mpesa_number',''),mpesa_number) ELSE mpesa_number END,
        payment_details_status=CASE WHEN ${status}='rejected' AND COALESCE(NULLIF(payment_details->>'mpesa_number',''),NULLIF(payment_details->>'pochi_number',''),NULLIF(payment_details->>'till_number',''),NULLIF(payment_details->>'paybill_number',''),NULLIF(payment_details->>'bank_account','')) IS NOT NULL THEN 'approved' ELSE ${status} END,
        pending_payment_details='{}'::jsonb,updated_at=NOW()
        WHERE id=${id} AND pending_payment_details<>'{}'::jsonb
        RETURNING id,display_name,payment_details_status,payment_details`;
      if(!seller)return res.status(404).json({error:'No pending payment details were found for this seller.'});
      await recordAudit('seller_payment_details_reviewed','seller',seller.id,seller.display_name,{decision:status});
      return res.status(200).json({seller});
    }
    if(action==='seller-order-refund') {
      const id=Number(b.seller_order_id),reference=String(b.refund_reference||'').trim().toUpperCase(),note=String(b.note||'').trim().slice(0,500);
      if(!Number.isSafeInteger(id)||id<1||reference.length<6)return res.status(400).json({error:'Enter the seller order and the M-Pesa refund transaction reference.'});
      const [result]=await sql`SELECT marketplace_admin_refund_seller_order_payment(${id},${reference},${note}) AS outcome`;
      const outcome=result?.outcome||{};
      if(outcome.result==='not_found')return res.status(404).json({error:'Seller order not found.'});
      if(outcome.result==='not_paid')return res.status(409).json({error:'Only a seller order with a confirmed direct payment can be marked refunded.'});
      if(outcome.result==='already_refunded')return res.status(409).json({error:'This seller payment has already been marked refunded.'});
      if(outcome.result==='invalid_reference')return res.status(400).json({error:'Enter a valid M-Pesa refund transaction reference.'});
      if(outcome.result!=='updated')return res.status(409).json({error:'The seller refund could not be recorded. Refresh and try again.'});
      await recordAudit('seller_order_refunded','seller_order',id,'Seller order refund #'+id,{refund_reference:reference});
      return res.status(200).json({seller_order:outcome.seller_order,message:'Seller refund recorded. The refund reference is saved and the customer has been notified.'});
    }
    if(action==='verify-listing-payment') {
      const id=Number(b.payment_id),status=String(b.status||'');
      if(!Number.isSafeInteger(id)||id<1||!['paid','failed'].includes(status))return res.status(400).json({error:'Invalid listing payment decision.'});
      if(status==='paid'&&String(b.payment_reference||'').trim().length<6)return res.status(400).json({error:'A payment reference must be recorded before verifying payment.'});
      const paymentReference=String(b.payment_reference||'').trim().slice(0,120);
      if(status==='paid') {
        const [saved]=await sql`
          UPDATE marketplace_listing_payments
          SET payment_reference=${paymentReference},submitted_at=COALESCE(submitted_at,NOW())
          WHERE id=${id} AND payment_status IN ('pending','failed')
          RETURNING id
        `;
        if(!saved)return res.status(404).json({error:'Pending listing payment not found.'});
      }
      const [verified]=await sql`SELECT marketplace_verify_listing_payment(${id},${status},${String(b.note||'').trim().slice(0,500)}) AS outcome`;
      const outcome=verified?.outcome||{};
      if(outcome.result==='not_found') return res.status(404).json({error:'Listing payment not found.'});
      if(outcome.result==='already_verified') return res.status(409).json({error:'This payment has already been verified.'});
      if(outcome.result==='not_verifiable') return res.status(409).json({error:'This payment has no submitted reference or cannot be verified.'});
      if(outcome.result==='duration_missing') return res.status(409).json({error:'Subscription plan duration is not configured.'});
      if(outcome.result==='plan_missing') return res.status(409).json({error:'The listing plan no longer exists.'});
      if(outcome.result!=='updated') return res.status(409).json({error:'The listing payment could not be verified. Refresh and try again.'});
      await recordAudit('listing_payment_verified','listing_payment',id,'Listing payment #'+id,{status,reference_recorded:Boolean(String(b.payment_reference||'').trim())});
      return res.status(200).json({payment:outcome.payment});
    }
    if(action==='product-decision') {
      const id=Number(b.product_id),status=String(b.status||''),note=String(b.note||'').trim().slice(0,500);
      if(!Number.isSafeInteger(id)||id<1||!['approved','rejected','suspended'].includes(status))return res.status(400).json({error:'Invalid product decision.'});
      const [product]=await sql`UPDATE products p SET listing_status=${status},listing_review_note=${note},active=(${status}='approved' AND (p.listing_plan_type='one_time' OR EXISTS (SELECT 1 FROM marketplace_seller_subscriptions ss WHERE ss.seller_id=p.seller_id AND ss.status='active' AND ss.expires_at>NOW()))),updated_at=NOW() FROM marketplace_sellers s WHERE p.id=${id} AND p.seller_id=s.id AND s.status='approved' AND p.listing_payment_status='paid' RETURNING p.id,p.name,p.listing_status,p.active`;
      if(!product)return res.status(404).json({error:'Seller product not found.'});
      await recordAudit('product_review_decision','product',product.id,product.name,{status,note_present:Boolean(note)});
      return res.status(200).json({product});
    }
    return res.status(400).json({error:'Unknown marketplace administration action.'});
  } catch(error) {
    if(error.code==='23505') return res.status(409).json({error:'This M-Pesa transaction reference has already been used for another payment.'});
    console.error('Marketplace admin API error:',error);
    return res.status(500).json({error:'Unable to manage marketplace records right now.'});
  }
}
