import { sql } from '../lib/db.js';
import { put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
import { sendCustomerOrderPush } from '../lib/customerPush.js';
import { getCustomerUserId } from '../lib/customerAuth.js';
import { limitPublicRequest } from '../lib/publicRateLimit.js';

const TERMS_VERSION = '2026-12-31-v2';
const clean = (v, max = 240) => String(v ?? '').trim().slice(0, max);
const slugify = v => clean(v, 140).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const phoneValid = v => /^\+?[0-9\s()-]{9,18}$/.test(String(v||'').trim());
const validProductImage = value => !value || /^https:\/\//i.test(value) || (/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) && value.length<=250000 && Math.floor((value.split(',')[1]?.length||0)*3/4)<=180*1024);
const productGallery = value => Array.isArray(value) ? value : [];

async function sellerFor(userId) {
  const [seller] = await sql`SELECT id,user_id,display_name,phone,mpesa_number,payment_details,pending_payment_details,payment_details_status,email,bio,status,terms_version,terms_accepted_at,created_at,business_address,tax_pin,receipt_logo_url,receipt_footer,return_policy,receipt_design,store_slug,delivery_settings FROM marketplace_sellers WHERE user_id=${userId} LIMIT 1`;
  return seller || null;
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow','GET, POST');
    return res.status(405).json({error:'Method not allowed.'});
  }
  try {
    const userId = await getCustomerUserId(req);
    if (!userId) return res.status(401).json({error:'Sign in to access the seller marketplace.'});
    if (req.method === 'GET') {
      const seller = await sellerFor(userId);
      const campaigns = await sql`SELECT c.id,c.name,c.description,c.starts_at,c.ends_at,c.minimum_discount_percent,c.maximum_discount_percent
        FROM marketplace_campaigns c WHERE c.seller_nominations_open=TRUE AND c.status IN ('draft','active') AND c.ends_at>NOW() ORDER BY c.starts_at ASC`;
      const packages = await sql`SELECT code,name,product_limit,fee_kes,billing_type,duration_days,offer_percent,offer_starts_at,offer_ends_at,CASE WHEN offer_percent>0 AND offer_starts_at<=NOW() AND offer_ends_at>NOW() THEN ROUND(fee_kes*(100-offer_percent)/100.0)::int ELSE fee_kes END AS effective_fee_kes,(offer_percent>0 AND offer_starts_at<=NOW() AND offer_ends_at>NOW()) AS offer_active FROM marketplace_listing_packages WHERE active=TRUE ORDER BY fee_kes,product_limit`;
      if (!seller) return res.status(200).json({seller:null,packages,subscription:null,campaigns:[]});
      await sql`SELECT marketplace_expire_seller_subscription(${seller.id}) AS result`;
      if (req.query?.report === '1') {
        const start = String(req.query.start || '').slice(0,10);
        const end = String(req.query.end || '').slice(0,10);
        const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value+'T00:00:00Z'));
        if (!validDate(start) || !validDate(end) || start > end) return res.status(400).json({error:'Choose a valid report start and end date.'});
        const [totals] = await sql`
          SELECT COALESCE(SUM(oi.line_total_kes),0)::int AS gross_sales_kes,
            COUNT(DISTINCT so.id)::int AS paid_orders
          FROM marketplace_seller_orders so
          JOIN orders o ON o.id=so.order_id
          JOIN order_items oi ON oi.order_id=o.id
          JOIN products p ON p.id=oi.product_id AND p.seller_id=so.seller_id
          WHERE so.seller_id=${seller.id} AND so.payment_status='paid'
            AND o.created_at >= ${start}::date AND o.created_at < (${end}::date + interval '1 day')
        `;
        const monthly = await sql`
          SELECT to_char(date_trunc('month',o.created_at),'Mon YYYY') AS month,
            SUM(oi.line_total_kes)::int AS gross_sales_kes, COUNT(DISTINCT so.id)::int AS paid_orders
          FROM marketplace_seller_orders so
          JOIN orders o ON o.id=so.order_id
          JOIN order_items oi ON oi.order_id=o.id
          JOIN products p ON p.id=oi.product_id AND p.seller_id=so.seller_id
          WHERE so.seller_id=${seller.id} AND so.payment_status='paid'
            AND o.created_at >= ${start}::date AND o.created_at < (${end}::date + interval '1 day')
          GROUP BY date_trunc('month',o.created_at) ORDER BY date_trunc('month',o.created_at)
        `;
        const products = await sql`
          SELECT p.name, SUM(oi.quantity)::int AS units_sold, SUM(oi.line_total_kes)::int AS gross_sales_kes
          FROM marketplace_seller_orders so
          JOIN orders o ON o.id=so.order_id
          JOIN order_items oi ON oi.order_id=o.id
          JOIN products p ON p.id=oi.product_id AND p.seller_id=so.seller_id
          WHERE so.seller_id=${seller.id} AND so.payment_status='paid'
            AND o.created_at >= ${start}::date AND o.created_at < (${end}::date + interval '1 day')
          GROUP BY p.id,p.name ORDER BY gross_sales_kes DESC
        `;
        return res.status(200).json({start,end,totals,monthly,products});
      }
      // Create deduplicated inventory alerts when tracked stock is low or exhausted.
      await sql`
        WITH inventory AS (
          SELECT p.id AS entity_id,'product'::text AS entity_type,p.name AS product_name,
            NULL::text AS size,NULL::text AS color,p.stock_quantity::int AS quantity
          FROM products p
          WHERE p.seller_id=${seller.id} AND NOT EXISTS(SELECT 1 FROM product_variants v WHERE v.product_id=p.id)
            AND p.stock_quantity IS NOT NULL AND p.stock_quantity<=5
          UNION ALL
          SELECT v.id,'variant'::text,p.name,v.size,v.color,v.stock_quantity::int
          FROM product_variants v JOIN products p ON p.id=v.product_id
          WHERE p.seller_id=${seller.id} AND v.stock_quantity<=5
        ), alerts AS (
          SELECT *,CASE WHEN quantity=0 THEN 'inventory_out' ELSE 'inventory_low' END AS notification_type
          FROM inventory
        )
        INSERT INTO marketplace_seller_notifications(seller_id,notification_type,title,message,entity_type,entity_id)
        SELECT ${seller.id},notification_type,
          CASE WHEN quantity=0 THEN 'Shoe size out of stock' ELSE 'Low shoe stock' END,
          CASE WHEN quantity=0 THEN
            product_name || COALESCE(' · Size '||size,'') || COALESCE(' · '||color,'') || ' is out of stock. Restock it to continue selling.'
          ELSE
            product_name || COALESCE(' · Size '||size,'') || COALESCE(' · '||color,'') || ' has only '||quantity||' pair(s) left.'
          END,
          entity_type,entity_id
        FROM alerts a
        WHERE NOT EXISTS(
          SELECT 1 FROM marketplace_seller_notifications n
          WHERE n.seller_id=${seller.id} AND n.entity_type=a.entity_type AND n.entity_id=a.entity_id
            AND n.notification_type=a.notification_type AND n.created_at>NOW()-interval '24 hours'
        )
      `;
      const notifications = await sql`SELECT id,notification_type,title,message,entity_type,entity_id,read_at,created_at FROM marketplace_seller_notifications WHERE seller_id=${seller.id} ORDER BY created_at DESC LIMIT 50`;
      const [notificationCount] = await sql`SELECT COUNT(*)::int AS unread_count FROM marketplace_seller_notifications WHERE seller_id=${seller.id} AND read_at IS NULL`;
      const [subscription] = await sql`SELECT ss.id,ss.plan_code,ss.started_at,ss.expires_at,ss.status,pkg.product_limit FROM marketplace_seller_subscriptions ss JOIN marketplace_listing_packages pkg ON pkg.code=ss.plan_code WHERE ss.seller_id=${seller.id} AND ss.status='active' AND ss.expires_at>NOW() ORDER BY ss.expires_at DESC LIMIT 1`;
      const campaignNominations = await sql`SELECT cp.id,cp.campaign_id,cp.product_id,cp.discount_percent,cp.status,cp.created_at,c.name AS campaign_name,c.starts_at,c.ends_at,p.name AS product_name
        FROM marketplace_campaign_products cp JOIN marketplace_campaigns c ON c.id=cp.campaign_id JOIN products p ON p.id=cp.product_id
        WHERE cp.seller_id=${seller.id} ORDER BY cp.created_at DESC LIMIT 100`;
      const [unreadMessages] = await sql`SELECT COUNT(*)::int AS unread_count FROM marketplace_messages m JOIN marketplace_conversations c ON c.id=m.conversation_id WHERE c.seller_id=${seller.id} AND m.sender_role IN ('customer','admin') AND m.read_at IS NULL`;
      const sellerReviews = await sql`SELECT r.id,r.rating,r.review_title,r.review_body,r.status,r.seller_response,r.seller_response_at,r.created_at,r.customer_name,p.name AS product_name,p.slug AS product_slug,o.order_number
        FROM product_reviews r JOIN products p ON p.id=r.product_id JOIN orders o ON o.id=r.order_id
        WHERE p.seller_id=${seller.id} ORDER BY r.created_at DESC LIMIT 100`;
      const products = await sql`SELECT p.id,p.slug,p.name,p.category,p.description,p.active,CASE WHEN p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW() THEN p.price_kes ELSE COALESCE(p.original_price_kes,p.price_kes) END AS price_kes,p.price_kes AS promotion_price_kes,p.original_price_kes,p.promotion_starts_at,p.promotion_ends_at,(p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW()) AS promotion_active,p.image_url,p.gallery_images,p.stock_quantity,p.listing_status,p.listing_fee_kes,p.listing_payment_status,p.listing_plan_type,p.listing_review_note,p.created_at,COALESCE((SELECT json_agg(json_build_object('id',v.id,'size',v.size,'color',v.color,'color_hex',v.color_hex,'stock_quantity',v.stock_quantity,'price_kes',v.price_kes) ORDER BY v.size,v.color) FROM product_variants v WHERE v.product_id=p.id),'[]'::json) AS variants FROM products p WHERE p.seller_id=${seller.id} ORDER BY p.created_at DESC`;
      const orders = await sql`SELECT so.id,so.order_id,so.status AS seller_status,so.payment_status,so.payment_reference,so.payment_confirmed_at,so.refund_reference,so.refunded_at,so.delivery_method,so.delivery_fee_kes,so.delivery_area,so.delivery_note,so.courier_name,so.tracking_reference,so.dispatched_at,so.delivered_at,so.collection_instructions,so.created_at,o.order_number,o.customer_name,o.phone,o.delivery_location,o.status AS order_status,o.created_at AS order_created_at,
        COALESCE(json_agg(json_build_object('name',oi.product_name,'quantity',oi.quantity,'size',oi.variant_size,'color',oi.variant_color,'unitPrice',oi.unit_price_kes,'lineTotal',oi.line_total_kes)) FILTER (WHERE oi.id IS NOT NULL),'[]'::json) AS items,
        COALESCE(SUM(oi.line_total_kes),0)::int AS gross_sales_kes
        FROM marketplace_seller_orders so JOIN orders o ON o.id=so.order_id
        JOIN order_items oi ON oi.order_id=o.id JOIN products p ON p.id=oi.product_id AND p.seller_id=so.seller_id
        WHERE so.seller_id=${seller.id} GROUP BY so.id,o.id ORDER BY o.created_at DESC LIMIT 200`;
      const payments = await sql`SELECT lp.id,lp.package_code,p.name AS package_name,lp.amount_kes,lp.payment_status,lp.payment_reference,lp.verified_at,lp.created_at,lp.product_ids,p.product_limit,p.billing_type,p.duration_days FROM marketplace_listing_payments lp JOIN marketplace_listing_packages p ON p.code=lp.package_code WHERE lp.seller_id=${seller.id} ORDER BY lp.created_at DESC`;
      const [earnings] = await sql`
        SELECT
          COALESCE(SUM(oi.line_total_kes),0)::int AS gross_sales_kes,
          COALESCE(SUM(oi.line_total_kes) FILTER (WHERE so.payment_status='paid'),0)::int AS paid_sales_kes,
          COALESCE(SUM(oi.line_total_kes) FILTER (WHERE so.payment_status='pending'),0)::int AS awaiting_payment_kes,
          COUNT(DISTINCT so.id) FILTER (WHERE so.payment_status='paid')::int AS paid_orders
        FROM marketplace_seller_orders so
        JOIN orders o ON o.id=so.order_id
        JOIN order_items oi ON oi.order_id=o.id
        JOIN products p ON p.id=oi.product_id AND p.seller_id=so.seller_id
        WHERE so.seller_id=${seller.id}
      `;
      const [analytics] = await sql`SELECT
        COUNT(*)::int AS total_orders,
        COUNT(*) FILTER (WHERE status='pending')::int AS pending_orders,
        COUNT(*) FILTER (WHERE status IN ('accepted','preparing','ready'))::int AS processing_orders,
        COUNT(*) FILTER (WHERE status='delivered')::int AS delivered_orders,
        COUNT(*) FILTER (WHERE status='cancelled')::int AS cancelled_orders
        FROM marketplace_seller_orders WHERE seller_id=${seller.id}`;
      const topProducts = await sql`
        SELECT p.id,p.name,COALESCE(SUM(oi.quantity),0)::int AS units_sold,
          COALESCE(SUM(oi.line_total_kes),0)::int AS gross_sales_kes
        FROM marketplace_seller_orders so
        JOIN orders o ON o.id=so.order_id
        JOIN order_items oi ON oi.order_id=o.id
        JOIN products p ON p.id=oi.product_id AND p.seller_id=so.seller_id
        WHERE so.seller_id=${seller.id} AND so.payment_status='paid'
        GROUP BY p.id,p.name ORDER BY gross_sales_kes DESC LIMIT 5
      `;
      const monthlySales = await sql`WITH months AS (
        SELECT generate_series(date_trunc('month',CURRENT_DATE)-interval '5 months',
          date_trunc('month',CURRENT_DATE),interval '1 month') AS month_start
      ), totals AS (
        SELECT date_trunc('month',o.created_at) AS month_start,
          SUM(oi.line_total_kes)::int AS gross_sales_kes,
          COUNT(DISTINCT so.id)::int AS paid_orders
        FROM marketplace_seller_orders so
        JOIN orders o ON o.id=so.order_id
        JOIN order_items oi ON oi.order_id=o.id
        JOIN products p ON p.id=oi.product_id AND p.seller_id=so.seller_id
        WHERE so.seller_id=${seller.id} AND so.payment_status='paid'
          AND o.created_at>=date_trunc('month',CURRENT_DATE)-interval '5 months'
        GROUP BY 1
      )
      SELECT to_char(m.month_start,'Mon YYYY') AS month,
        COALESCE(t.gross_sales_kes,0)::int AS gross_sales_kes,
        COALESCE(t.paid_orders,0)::int AS paid_orders
      FROM months m LEFT JOIN totals t USING(month_start) ORDER BY m.month_start`;
      const analyticsPayload = {
        ...analytics,
        top_products: topProducts,
        monthly_sales: monthlySales
      };
      const subscriptionUsage=subscription?products.filter(p=>['approved','pending_review'].includes(p.listing_status)).length:0;
      if(subscription) { subscription.used_slots=subscriptionUsage; subscription.remaining_slots=Math.max(0,Number(subscription.product_limit)-subscriptionUsage); }
      return res.status(200).json({seller,packages,campaigns,campaignNominations,products,orders,payments,earnings,analytics:analyticsPayload,subscription,notifications,sellerReviews,unread_messages:unreadMessages?.unread_count||0,unread_notifications:notificationCount?.unread_count||0});
    }

    if (!await limitPublicRequest(req,res,{scope:'seller-marketplace',maxAttempts:20})) return;
    const body=req.body||{};
    if(body.action==='upload-photo'){
      const seller=await sellerFor(userId);
      if(!seller)return res.status(404).json({error:'Seller account not found.'});
      if(seller.status!=='approved')return res.status(403).json({error:'Your seller account must be approved before uploading product photos.'});
      const mimeType=clean(body.mimeType,40).toLowerCase(),encoded=String(body.data||'');
      const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
      if(!extensions[mimeType]||!encoded||encoded.length>250000||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return res.status(400).json({error:'Choose a compressed JPEG, PNG or WebP photo up to 180 KB.'});
      const bytes=Buffer.from(encoded,'base64');
      if(!bytes.length||bytes.length>180*1024)return res.status(413).json({error:'Each compressed product photo must be 180 KB or smaller.'});
      const valid=mimeType==='image/jpeg'?bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff:mimeType==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
      if(!valid)return res.status(400).json({error:'The selected file is not a valid supported image.'});
      if(process.env.BLOB_READ_WRITE_TOKEN&&process.env.BLOB_READ_WRITE_TOKEN!=='preview-disabled'){
        try{
          const blob=await put('seller-products/'+seller.id+'/'+randomUUID()+'.'+extensions[mimeType],bytes,{access:'public',addRandomSuffix:true,contentType:mimeType,cacheControlMaxAge:31536000});
          return res.status(201).json({url:blob.url,storage:'blob'});
        }catch(error){
          console.error('Seller product image Blob upload failed:',error);
          return res.status(503).json({error:'Image storage is temporarily unavailable. Please try again shortly.'});
        }
      }
      return res.status(201).json({url:'data:'+mimeType+';base64,'+encoded,storage:'database'});
    }
    if (body.action==='register') {
      const existing=await sellerFor(userId);
      if (existing) return res.status(409).json({error:'A seller application already exists for this account.'});
      const name=clean(body.display_name,120), phone=clean(body.phone,30), email=clean(body.email,180), bio=clean(body.bio,1000);
      const details=body.payment_details&&typeof body.payment_details==='object'&&!Array.isArray(body.payment_details)?body.payment_details:{};
      const paymentDetails={mpesa_type:clean(details.mpesa_type,30),mpesa_number:clean(details.mpesa_number,30),pochi_number:clean(details.pochi_number,30),till_number:clean(details.till_number,30),paybill_number:clean(details.paybill_number,30),paybill_account:clean(details.paybill_account,80),account_name:clean(details.account_name,120),bank_name:clean(details.bank_name,120),bank_account:clean(details.bank_account,80),instructions:clean(details.instructions,500)};
      const hasMethod=!!(paymentDetails.mpesa_number||paymentDetails.pochi_number||paymentDetails.till_number||paymentDetails.paybill_number||paymentDetails.bank_account);
      if(name.length<2||!phoneValid(phone)||!hasMethod) return res.status(400).json({error:'Enter a shop name, valid contact phone and at least one customer payment method.'});
      if(paymentDetails.mpesa_number&&!phoneValid(paymentDetails.mpesa_number))return res.status(400).json({error:'Enter a valid M-Pesa number.'});
      if(paymentDetails.pochi_number&&!phoneValid(paymentDetails.pochi_number))return res.status(400).json({error:'Enter a valid Pochi la Biashara number.'});
      if(paymentDetails.paybill_number&&!paymentDetails.paybill_account)return res.status(400).json({error:'Enter the Paybill account number.'});
      if(body.terms_version!==TERMS_VERSION||body.accept_terms!==true) return res.status(400).json({error:'You must accept the current seller terms before applying.'});
      const [seller]=await sql`INSERT INTO marketplace_sellers(user_id,display_name,phone,mpesa_number,pending_payment_details,payment_details_status,email,bio,terms_version) VALUES(${userId},${name},${phone},${paymentDetails.mpesa_number},${JSON.stringify(paymentDetails)}::jsonb,'pending',${email},${bio},${TERMS_VERSION}) RETURNING id,user_id,display_name,phone,mpesa_number,pending_payment_details,payment_details_status,email,bio,status,terms_version,terms_accepted_at,created_at`;
      return res.status(201).json({seller,message:'Your seller application has been submitted for administrator review.'});
    }
    const seller=await sellerFor(userId);
    if(!seller) return res.status(403).json({error:'Submit a seller application before using seller tools.'});
    if(body.action==='profile-update') {
      const displayName=clean(body.display_name,120);
      const phone=clean(body.phone,30);
      const details=body.payment_details&&typeof body.payment_details==='object'&&!Array.isArray(body.payment_details)?body.payment_details:{};
      const paymentDetails={mpesa_type:clean(details.mpesa_type,30),mpesa_number:clean(details.mpesa_number,30),pochi_number:clean(details.pochi_number,30),till_number:clean(details.till_number,30),paybill_number:clean(details.paybill_number,30),paybill_account:clean(details.paybill_account,80),account_name:clean(details.account_name,120),bank_name:clean(details.bank_name,120),bank_account:clean(details.bank_account,80),instructions:clean(details.instructions,500)};
      const currentDetails=seller.pending_payment_details&&Object.keys(seller.pending_payment_details).length?seller.pending_payment_details:(seller.payment_details||{});
      const paymentKeys=['mpesa_type','mpesa_number','pochi_number','till_number','paybill_number','paybill_account','account_name','bank_name','bank_account','instructions'];
      const normaliseDetails=value=>Object.fromEntries(paymentKeys.map(key=>[key,clean(value?.[key],key==='instructions'?500:key==='account_name'||key==='bank_name'?120:key==='paybill_account'||key==='bank_account'?80:30)]));
      const paymentDetailsChanged=JSON.stringify(normaliseDetails(paymentDetails))!==JSON.stringify(normaliseDetails(currentDetails))||seller.payment_details_status==='rejected';
      const hasMethod=!!(paymentDetails.mpesa_number||paymentDetails.pochi_number||paymentDetails.till_number||paymentDetails.paybill_number||paymentDetails.bank_account);
      const email=clean(body.email,180);
      const bio=clean(body.bio,1000);
      if(displayName.length<2||!phoneValid(phone)||!hasMethod) return res.status(400).json({error:'Enter a shop name, valid contact phone and at least one customer payment method.'});
      if(paymentDetails.mpesa_number&&!phoneValid(paymentDetails.mpesa_number))return res.status(400).json({error:'Enter a valid M-Pesa number.'});
      if(paymentDetails.pochi_number&&!phoneValid(paymentDetails.pochi_number))return res.status(400).json({error:'Enter a valid Pochi la Biashara number.'});
      if(paymentDetails.paybill_number&&!paymentDetails.paybill_account)return res.status(400).json({error:'Enter the Paybill account number.'});
      if(email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return res.status(400).json({error:'Enter a valid business email address.'});
      const [updated]=await sql`UPDATE marketplace_sellers SET display_name=${displayName},phone=${phone},email=${email},bio=${bio},
        pending_payment_details=CASE WHEN ${paymentDetailsChanged} THEN ${JSON.stringify(paymentDetails)}::jsonb ELSE pending_payment_details END,
        payment_details_status=CASE WHEN ${paymentDetailsChanged} AND payment_details<>'{}'::jsonb THEN 'approved' WHEN ${paymentDetailsChanged} THEN 'pending' ELSE payment_details_status END,
        updated_at=NOW() WHERE id=${seller.id}
        RETURNING id,display_name,phone,mpesa_number,payment_details,pending_payment_details,payment_details_status,email,bio,status`;
      return res.status(200).json({seller:updated,message:paymentDetailsChanged?'Business profile saved. Your updated payment details are awaiting administrator review.':'Business profile saved. Your payment details did not change, so no new payment review was needed.'});
    }
    if(body.action==='delivery-settings') {
      const settings=body.settings&&typeof body.settings==='object'&&!Array.isArray(body.settings)?body.settings:{};
      const fee=Number(settings.delivery_fee_kes??0),freeFrom=settings.free_delivery_from_kes===''||settings.free_delivery_from_kes==null?null:Number(settings.free_delivery_from_kes);
      const minDays=Number(settings.estimated_days_min??1),maxDays=Number(settings.estimated_days_max??3);
      const areas=Array.isArray(settings.delivery_areas)?settings.delivery_areas.map(v=>clean(v,80)).filter(Boolean).slice(0,30):[];
      const instructions=clean(settings.collection_instructions,500);
      if(!Number.isSafeInteger(fee)||fee<0||fee>100000||!(freeFrom===null||(Number.isSafeInteger(freeFrom)&&freeFrom>=0&&freeFrom<=10000000))||!Number.isInteger(minDays)||!Number.isInteger(maxDays)||minDays<1||maxDays<minDays||maxDays>60)
        return res.status(400).json({error:'Enter a valid delivery fee, free-delivery threshold and estimated delivery window.'});
      const value={delivery_enabled:settings.delivery_enabled!==false,collection_enabled:settings.collection_enabled!==false,delivery_fee_kes:fee,free_delivery_from_kes:freeFrom,delivery_areas:areas,estimated_days_min:minDays,estimated_days_max:maxDays,collection_instructions:instructions};
      const [updated]=await sql`UPDATE marketplace_sellers SET delivery_settings=${JSON.stringify(value)}::jsonb,updated_at=NOW() WHERE id=${seller.id} RETURNING id,delivery_settings`;
      return res.status(200).json({seller:updated,message:'Delivery settings saved. Customers can see your available arrangements before ordering.'});
    }
    if(body.action==='delivery-update') {
      const id=Number(body.seller_order_id),method=clean(body.delivery_method,30),fee=Number(body.delivery_fee_kes??0);
      const area=clean(body.delivery_area,180),note=clean(body.delivery_note,500),courier=clean(body.courier_name,100),reference=clean(body.tracking_reference,120),collection=clean(body.collection_instructions,500);
      if(!Number.isSafeInteger(id)||id<1||!['seller_delivery','courier','collection'].includes(method)||!Number.isSafeInteger(fee)||fee<0||fee>100000)
        return res.status(400).json({error:'Choose a valid delivery method and fee.'});
      if(method==='courier'&&(!courier||!reference))return res.status(400).json({error:'Enter the courier name and tracking reference.'});
      const configured=seller.delivery_settings||{};
      if(method==='collection'&&configured.collection_enabled===false)return res.status(409).json({error:'Customer collection is disabled in your delivery settings.'});
      if(method!=='collection'&&configured.delivery_enabled===false)return res.status(409).json({error:'Seller delivery is disabled in your delivery settings.'});
      const [updated]=await sql`UPDATE marketplace_seller_orders so SET delivery_method=${method},delivery_fee_kes=${fee},delivery_area=${area},delivery_note=${note},courier_name=${method==='courier'?courier:null},tracking_reference=${method==='courier'?reference:null},collection_instructions=${method==='collection'?collection:null},updated_at=NOW()
        FROM orders o WHERE so.id=${id} AND so.seller_id=${seller.id} AND so.order_id=o.id AND so.payment_status='paid' AND so.status NOT IN ('cancelled','delivered')
        RETURNING so.id,so.order_id,so.delivery_method,so.delivery_fee_kes,so.delivery_area,so.delivery_note,so.courier_name,so.tracking_reference,so.collection_instructions`;
      if(!updated)return res.status(404).json({error:'A paid, active seller order was not found.'});
      await sql`INSERT INTO marketplace_customer_order_notifications(order_id,seller_order_id,status,title,message)
        VALUES(${updated.order_id},${updated.id},'delivery_arranged','Delivery arrangement updated',
          ${method==='collection'?'The seller has arranged customer collection. Check the collection instructions in your order tracking.':method==='courier'?'The seller has added courier details and a tracking reference to your order.':'The seller has updated your delivery arrangement.'})`;
      return res.status(200).json({delivery:updated,message:'Delivery arrangement saved and customer notified.'});
    }
    if(body.action==='notification-read'||body.action==='notification-unread') {
      const id=Number(body.notification_id),read=body.action==='notification-read';
      if(!Number.isSafeInteger(id)||id<1) return res.status(400).json({error:'Choose a valid notification.'});
      const [notification]=await sql`UPDATE marketplace_seller_notifications SET read_at=CASE WHEN ${read} THEN COALESCE(read_at,NOW()) ELSE NULL END WHERE id=${id} AND seller_id=${seller.id} RETURNING id,read_at`;
      if(!notification) return res.status(404).json({error:'Notification not found.'});
      return res.status(200).json({notification,message:read?'Notification marked as read.':'Notification marked as unread.'});
    }
    if(body.action==='notification-clear') {
      const id=Number(body.notification_id);
      if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a valid notification.'});
      const [notification]=await sql`DELETE FROM marketplace_seller_notifications
        WHERE id=${id} AND seller_id=${seller.id} RETURNING id`;
      if(!notification)return res.status(404).json({error:'Notification not found.'});
      return res.status(200).json({notification,message:'Notification cleared.'});
    }
    if(body.action==='notifications-clear-read') {
      const [result]=await sql`WITH removed AS (
        DELETE FROM marketplace_seller_notifications WHERE seller_id=${seller.id} AND read_at IS NOT NULL RETURNING id
      ) SELECT COUNT(*)::int AS cleared_count FROM removed`;
      return res.status(200).json({cleared_count:result.cleared_count,message:'Read notifications cleared.'});
    }
    if(body.action==='notifications-read-all') {
      const [result]=await sql`WITH updated AS (UPDATE marketplace_seller_notifications SET read_at=NOW() WHERE seller_id=${seller.id} AND read_at IS NULL RETURNING id) SELECT COUNT(*)::int AS updated_count FROM updated`;
      return res.status(200).json({updated_count:result.updated_count,message:'All notifications marked as read.'});
    }
    if(body.action==='receipt-settings') {
      const businessAddress=clean(body.business_address,300);
      const taxPin=clean(body.tax_pin,40).toUpperCase();
      const receiptLogoUrl=clean(body.receipt_logo_url,205000);
      const receiptFooter=clean(body.receipt_footer,240);
      const returnPolicy=clean(body.return_policy,500);
      const layout=body.receipt_layout==='A4'?'A4':'80mm';
      const accent=String(body.receipt_accent||'#173b2b').trim();
      const heading=clean(body.receipt_heading||'CUSTOMER RECEIPT',60);
      const validAccent=/^#[0-9a-fA-F]{6}$/.test(accent);
      const validLogoUrl=!receiptLogoUrl||/^https:\/\//i.test(receiptLogoUrl); const validLogoUpload=/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(receiptLogoUrl)&&receiptLogoUrl.length<=205000; if(!validLogoUrl&&!validLogoUpload) return res.status(400).json({error:'Upload a PNG, JPG or WebP logo up to 150 KB, or use a secure HTTPS image URL.'});
      if(!validAccent) return res.status(400).json({error:'Choose a valid receipt accent colour.'});
      if(taxPin && !/^[A-Z0-9-]{4,40}$/.test(taxPin)) return res.status(400).json({error:'Enter a valid-looking tax PIN or leave it blank.'});
      const receiptDesign={layout,accent,heading};
      const [updated]=await sql`UPDATE marketplace_sellers SET business_address=${businessAddress},tax_pin=${taxPin},receipt_logo_url=${receiptLogoUrl},receipt_footer=${receiptFooter},return_policy=${returnPolicy},receipt_design=${JSON.stringify(receiptDesign)}::jsonb,updated_at=NOW() WHERE id=${seller.id} RETURNING id,business_address,tax_pin,receipt_logo_url,receipt_footer,return_policy,receipt_design`;
      return res.status(200).json({seller:updated,message:'Receipt settings saved.'});
    }
    if(body.action==='campaign-nomination'){
      if(seller.status!=='approved')return res.status(403).json({error:'Your seller account must be approved to nominate products.'});
      const campaignId=Number(body.campaign_id),productId=Number(body.product_id),discount=Number(body.discount_percent);
      if(!Number.isSafeInteger(campaignId)||campaignId<1||!Number.isSafeInteger(productId)||productId<1||!Number.isInteger(discount)||discount<1||discount>90)
        return res.status(400).json({error:'Choose a product, campaign and valid discount.'});
      const [campaign]=await sql`SELECT id,name,minimum_discount_percent,maximum_discount_percent FROM marketplace_campaigns
        WHERE id=${campaignId} AND seller_nominations_open=TRUE AND status IN ('draft','active') AND ends_at>NOW() LIMIT 1`;
      if(!campaign)return res.status(404).json({error:'This campaign is not accepting nominations.'});
      if(discount<campaign.minimum_discount_percent||discount>campaign.maximum_discount_percent)return res.status(400).json({error:'Discount must be between '+campaign.minimum_discount_percent+'% and '+campaign.maximum_discount_percent+'% for this campaign.'});
      const [product]=await sql`SELECT id,name FROM products WHERE id=${productId} AND seller_id=${seller.id} AND active=TRUE AND listing_status='approved' AND listing_payment_status='paid' LIMIT 1`;
      if(!product)return res.status(404).json({error:'Choose one of your live, approved and paid listings.'});
      const [nomination]=await sql`INSERT INTO marketplace_campaign_products(campaign_id,product_id,seller_id,discount_percent,status)
        VALUES(${campaignId},${productId},${seller.id},${discount},'pending')
        ON CONFLICT(campaign_id,product_id) DO UPDATE SET discount_percent=EXCLUDED.discount_percent,status='pending',reviewed_at=NULL,reviewed_by=NULL,updated_at=NOW()
        WHERE marketplace_campaign_products.status IN ('rejected','withdrawn')
        RETURNING id,campaign_id,product_id,discount_percent,status`;
      if(!nomination)return res.status(409).json({error:'This product has already been nominated for this campaign.'});
      return res.status(201).json({nomination,message:'Product nominated. It will join the campaign after administrator approval.'});
    }
    if(body.action==='review-response'){
      if(seller.status!=='approved')return res.status(403).json({error:'Your seller account must be approved to respond to reviews.'});
      const reviewId=Number(body.review_id),response=clean(body.response,1200);
      if(!Number.isSafeInteger(reviewId)||reviewId<1||!response)return res.status(400).json({error:'Write a response before saving.'});
      if(response.length>1200)return res.status(400).json({error:'Your response must be 1,200 characters or fewer.'});
      const [updated]=await sql`UPDATE product_reviews r SET seller_response=${response},seller_response_at=NOW(),seller_response_by=${seller.id}
        FROM products p WHERE r.id=${reviewId} AND r.product_id=p.id AND p.seller_id=${seller.id} AND r.status='approved'
        RETURNING r.id,r.seller_response,r.seller_response_at`;
      if(!updated)return res.status(404).json({error:'Only approved reviews for your own products can receive a seller response.'});
      return res.status(200).json({review:updated,message:'Your response has been published.'});
    }
    if(seller.status!=='approved') return res.status(403).json({error:seller.status==='suspended'?'Your seller account is suspended. Contact the administrator.':'Your seller application must be approved before you can list products.'});

    if(body.action==='listing-payment') {
      const code=clean(body.package_code,40);
      const [pack]=await sql`SELECT code,name,product_limit,fee_kes,billing_type,duration_days,CASE WHEN offer_percent>0 AND offer_starts_at<=NOW() AND offer_ends_at>NOW() THEN ROUND(fee_kes*(100-offer_percent)/100.0)::int ELSE fee_kes END AS effective_fee_kes,(offer_percent>0 AND offer_starts_at<=NOW() AND offer_ends_at>NOW()) AS offer_active FROM marketplace_listing_packages WHERE code=${code} AND active=TRUE`;
      if(!pack) return res.status(400).json({error:'Choose an available listing plan.'});
      if(pack.billing_type==='one_time') {
        const [activeSub]=await sql`SELECT id FROM marketplace_seller_subscriptions WHERE seller_id=${seller.id} AND status='active' AND expires_at>NOW() LIMIT 1`;
        if(activeSub) return res.status(409).json({error:'Your subscription already includes product listing slots. You do not need to pay per product until it expires.'});
      }
      const [payment]=await sql`INSERT INTO marketplace_listing_payments(seller_id,package_code,amount_kes) VALUES(${seller.id},${pack.code},${pack.effective_fee_kes}) RETURNING id,package_code,amount_kes,payment_status,created_at`;
      const paybillNumber=clean(process.env.SHOESHOP_PAYBILL_NUMBER,30);
      const accountReference='SUB-'+String(payment.id).padStart(8,'0');
      const paymentDetails={...payment,paybill_number:paybillNumber||null,account_reference:accountReference,account_name:clean(process.env.SHOESHOP_PAYBILL_ACCOUNT_NAME,120)||null};
      const message=paybillNumber
        ? 'Pay the exact amount to ShoeShop Kenya using the official PayBill and the unique account reference shown. Your subscription or listing payment is activated after payment verification.'
        : 'Your payment request has been created. ShoeShop Kenya’s official PayBill is being registered; payment instructions will appear here once it is configured.';
      return res.status(201).json({payment:paymentDetails,message});
    }
    if(body.action==='submit-reference') {
      const id=Number(body.payment_id), reference=clean(body.payment_reference,80).toUpperCase();
      if(!Number.isSafeInteger(id)||id<1||reference.length<6) return res.status(400).json({error:'Enter a valid payment and M-Pesa transaction code.'});
      const [payment]=await sql`UPDATE marketplace_listing_payments SET payment_reference=${reference},payment_method='mpesa',payment_status='pending' WHERE id=${id} AND seller_id=${seller.id} AND payment_status<>'paid' RETURNING id,payment_status,payment_reference`;
      if(!payment) return res.status(404).json({error:'Listing payment was not found or has already been verified.'});
      return res.status(200).json({payment,message:'Payment reference submitted. The administrator must verify it before your product can be published.'});
    }
    if(body.action==='product-remove') {
      const id=Number(body.product_id);
      if(!Number.isSafeInteger(id)||id<1) return res.status(400).json({error:'Choose a valid product.'});
      const [removed]=await sql`UPDATE products SET active=FALSE,listing_status='rejected',listing_review_note='Unpublished by seller',updated_at=NOW() WHERE id=${id} AND seller_id=${seller.id} RETURNING id,name`;
      if(!removed) return res.status(404).json({error:'That product was not found in your shop.'});
      return res.status(200).json({product:removed,message:'Listing removed from the shop. Its order and sales history has been preserved.'});
    }
    if(body.action==='product-update') {
      const galleryImages=productGallery(body.gallery_images);
      if(galleryImages.length>3||galleryImages.some(src=>typeof src!=='string'||!validProductImage(src)))return res.status(400).json({error:'Add no more than 3 extra product photos. Each photo must be a compressed PNG, JPG, WebP or secure HTTPS image.'});
      const id=Number(body.product_id),name=clean(body.name,140),category=clean(body.category,60),price=Number(body.price_kes);
      const originalPrice=body.original_price_kes===''||body.original_price_kes==null?null:Number(body.original_price_kes);
      const promoStart=body.promotion_starts_at?new Date(body.promotion_starts_at):null,promoEnd=body.promotion_ends_at?new Date(body.promotion_ends_at):null;
      const description=clean(body.description,2000),image=clean(body.image_url,250000),stock=body.stock_quantity===''||body.stock_quantity==null?null:Number(body.stock_quantity);
      if(!Number.isSafeInteger(id)||id<1||name.length<2||!category||!Number.isSafeInteger(price)||price<1||(stock!==null&&(!Number.isSafeInteger(stock)||stock<0))) return res.status(400).json({error:'Enter a valid product, name, category, price and stock quantity.'});
      if(originalPrice!==null&&(!Number.isSafeInteger(originalPrice)||originalPrice<=price||!promoStart||!promoEnd||Number.isNaN(promoStart.getTime())||Number.isNaN(promoEnd.getTime())||promoEnd<=promoStart)) return res.status(400).json({error:'A promotion needs a higher original price and valid start/end times.'});
      if(originalPrice===null&&(body.promotion_starts_at||body.promotion_ends_at)) return res.status(400).json({error:'Enter an original price before setting a promotion period.'});
      const validUrl=!image||/^https:\/\//i.test(image),validUpload=/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image)&&image.length<=250000&&Math.floor((image.split(',')[1]?.length||0)*3/4)<=180*1024;
      if(!validUrl&&!validUpload)return res.status(400).json({error:'Use a secure HTTPS image URL or upload a compressed PNG, JPG or WebP photo up to 180 KB.'});
      const [existing]=await sql`SELECT id,listing_status,EXISTS(SELECT 1 FROM product_variants WHERE product_id=products.id) AS has_variants FROM products WHERE id=${id} AND seller_id=${seller.id} FOR UPDATE`;
      if(!existing)return res.status(404).json({error:'That product was not found in your shop.'});
      const [activeSubscription]=await sql`SELECT id FROM marketplace_seller_subscriptions WHERE seller_id=${seller.id} AND status='active' AND expires_at>NOW() ORDER BY expires_at DESC LIMIT 1`;
      const autoPublish=Boolean(activeSubscription);
      const [updated]=await sql`UPDATE products SET name=${name},category=${category},description=${description},price_kes=${price},original_price_kes=${originalPrice},promotion_starts_at=${promoStart},promotion_ends_at=${promoEnd},image_url=${image||null},gallery_images=${JSON.stringify(galleryImages)}::jsonb,stock_quantity=CASE WHEN ${existing.has_variants} THEN (SELECT COALESCE(SUM(stock_quantity),0)::int FROM product_variants WHERE product_id=${id}) ELSE ${stock} END,listing_status=${autoPublish?'approved':'pending_review'},active=${autoPublish},listing_review_note=NULL,updated_at=NOW() WHERE id=${id} AND seller_id=${seller.id} RETURNING id,name,listing_status,active`;
      return res.status(200).json({product:updated,message:autoPublish?'Product changes saved and published automatically under your active subscription.':'Product changes saved and sent for administrator review. The listing remains hidden until it is approved.'});
    }
    if(body.action==='product-variants') {
      const id=Number(body.product_id),variants=body.variants;
      if(!Number.isSafeInteger(id)||id<1||!Array.isArray(variants)||variants.length>100)return res.status(400).json({error:'Choose a product and provide up to 100 size/colour options.'});
      const [owned]=await sql`SELECT id FROM products WHERE id=${id} AND seller_id=${seller.id} FOR UPDATE`;
      if(!owned)return res.status(404).json({error:'That product was not found in your shop.'});
      if(variants.some(v=>!v||typeof v.size!=='string'||!clean(v.size,20)||typeof v.color!=='string'||!clean(v.color,40)||typeof v.color_hex!=='string'||!/^#[0-9a-f]{6}$/i.test(v.color_hex)||!Number.isSafeInteger(Number(v.stock_quantity))||Number(v.stock_quantity)<0||!Number.isSafeInteger(Number(v.price_kes))||Number(v.price_kes)<1))return res.status(400).json({error:'Each option needs a size, colour, six-digit hex swatch and non-negative stock.'});
      await sql`SELECT save_product_variants(${id},${JSON.stringify(variants)}::jsonb)`;
      const [updated]=await sql`UPDATE products SET stock_quantity=(SELECT COALESCE(SUM(stock_quantity),0)::int FROM product_variants WHERE product_id=${id}),updated_at=NOW() WHERE id=${id} RETURNING id,stock_quantity`;
      return res.status(200).json({product:updated,message:'Size, colour and stock options saved.'});
    }
    if(body.action==='product') {
      const galleryImages=productGallery(body.gallery_images);
      if(galleryImages.length>3||galleryImages.some(src=>typeof src!=='string'||!validProductImage(src)))return res.status(400).json({error:'Add no more than 3 extra product photos. Each photo must be a compressed PNG, JPG, WebP or secure HTTPS image.'});
      const incomingVariants=Array.isArray(body.variants)?body.variants:[];
      if(incomingVariants.length>100||incomingVariants.some(v=>!v||!String(v.size||'').trim()||!String(v.color||'').trim()||!/^#[0-9a-f]{6}$/i.test(String(v.color_hex||''))||!Number.isSafeInteger(Number(v.stock_quantity))||Number(v.stock_quantity)<0||!Number.isSafeInteger(Number(v.price_kes))||Number(v.price_kes)<1)||new Set(incomingVariants.map(v=>String(v.size).trim().toLowerCase()+'|'+String(v.color).trim().toLowerCase())).size!==incomingVariants.length)return res.status(400).json({error:'Check the size/colour options. Each combination must be unique and have a valid swatch and whole-number stock.'});
      const paymentId=Number(body.payment_id), name=clean(body.name,140), category=clean(body.category,60), price=Number(body.price_kes);
      const originalPrice=body.original_price_kes===''||body.original_price_kes==null?null:Number(body.original_price_kes);
      const promoStart=body.promotion_starts_at?new Date(body.promotion_starts_at):null, promoEnd=body.promotion_ends_at?new Date(body.promotion_ends_at):null;
      const description=clean(body.description,2000), image=clean(body.image_url,250000), stock=body.stock_quantity===''||body.stock_quantity==null?null:Number(body.stock_quantity);
      if(name.length<2||!category||!Number.isSafeInteger(price)||price<1||(stock!==null&&(!Number.isSafeInteger(stock)||stock<0))) return res.status(400).json({error:'Enter a product name, category, valid price and stock quantity.'});
      if(originalPrice!==null&&(!Number.isSafeInteger(originalPrice)||originalPrice<=price||!promoStart||!promoEnd||Number.isNaN(promoStart.getTime())||Number.isNaN(promoEnd.getTime())||promoEnd<=promoStart)) return res.status(400).json({error:'A promotion needs an original price higher than the selling price and a valid start and end date/time.'});
      if(originalPrice===null&&(body.promotion_starts_at||body.promotion_ends_at)) return res.status(400).json({error:'Enter an original price before setting a promotion period.'});
      const secureImageUrl=!image||/^https:\/\//i.test(image); const uploadedImage=/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image)&&image.length<=250000&&Math.floor((image.split(',')[1]?.length||0)*3/4)<=180*1024; if(!secureImageUrl&&!uploadedImage) return res.status(400).json({error:'Upload a PNG, JPG or WebP photo up to 180 KB, or use a secure HTTPS image URL.'});
      const [subscription]=await sql`SELECT id FROM marketplace_seller_subscriptions WHERE seller_id=${seller.id} AND status='active' AND expires_at>NOW() ORDER BY expires_at DESC LIMIT 1`;
      const planType=subscription?'subscription':'one_time';
      if(!subscription&&(!Number.isSafeInteger(paymentId)||paymentId<1)) return res.status(403).json({error:'Choose a verified Pay per product payment or activate a subscription first.'});
      const slug=slugify(name)+'-'+Date.now().toString(36);
      const [created]=await sql`SELECT marketplace_create_seller_product(
        ${seller.id},${subscription?null:paymentId},${name},${category},${description},${price},
        ${originalPrice},${promoStart},${promoEnd},'Seller listing','tan',${image||null},
        ${stock},${slug},${planType},${subscription?0:50}) AS outcome`;
      const outcome=created?.outcome||{};
      if(outcome.result==='seller_unavailable') return res.status(403).json({error:'Your seller account is not approved for listings.'});
      if(outcome.result==='payment_required'||outcome.result==='payment_invalid') return res.status(403).json({error:'A verified Pay per product payment is required.'});
      if(outcome.result==='credit_used') return res.status(409).json({error:'This payment has already been used for a product listing.'});
      if(outcome.result==='subscription_expired') return res.status(403).json({error:'Your listing subscription has expired. Renew it before adding products.'});
      if(outcome.result==='product_limit_reached') return res.status(409).json({error:'Your subscription is full ('+Number(outcome.used_slots||0)+' of '+Number(outcome.product_limit||0)+' product slots used). Upgrade your plan or wait until your subscription renews.'});
      if(outcome.result!=='created') return res.status(409).json({error:'The product could not be listed. Refresh and try again.'});
      if(incomingVariants.length){const productId=Number(outcome.product?.id);if(!Number.isSafeInteger(productId)||productId<1)return res.status(500).json({error:'Product was created but its size/colour inventory could not be attached. Contact support before retrying.'});await sql`SELECT save_product_variants(${productId},${JSON.stringify(incomingVariants)}::jsonb)`;await sql`UPDATE products SET stock_quantity=(SELECT COALESCE(SUM(stock_quantity),0)::int FROM product_variants WHERE product_id=${productId}) WHERE id=${productId} AND seller_id=${seller.id}`;}
      if(galleryImages.length) await sql`UPDATE products SET gallery_images=${JSON.stringify(galleryImages)}::jsonb WHERE id=${outcome.product.id} AND seller_id=${seller.id}`;
      if(subscription) await sql`UPDATE products SET listing_status='approved',active=TRUE,listing_review_note=NULL,updated_at=NOW() WHERE id=${outcome.product.id} AND seller_id=${seller.id}`;
      return res.status(201).json({product:{...outcome.product,listing_status:subscription?'approved':outcome.product?.listing_status},message:subscription?'Product published automatically under your active subscription.':'Product submitted. It will appear publicly after administrator approval.'});
    }
    if(body.action==='confirm-payment') {
      const id=Number(body.seller_order_id), reference=clean(body.payment_reference,80).toUpperCase();
      if(!Number.isSafeInteger(id)||id<1||reference.length<6) return res.status(400).json({error:'Enter the seller order and the M-Pesa transaction reference.'});
      const [result]=await sql`SELECT marketplace_confirm_seller_order_payment(${seller.id},${id},${reference}) AS outcome`;
      const outcome=result?.outcome||{};
      if(outcome.result==='not_found') return res.status(404).json({error:'Seller order not found.'});
      if(outcome.result==='order_cancelled') return res.status(409).json({error:'This order has been cancelled. A payment cannot be confirmed against it.'});
      if(outcome.result==='already_paid') return res.status(409).json({error:'Payment has already been confirmed for this seller order.'});
      if(outcome.result==='already_refunded') return res.status(409).json({error:'This seller payment has already been refunded and cannot be confirmed again.'});
      if(outcome.result==='invalid_reference') return res.status(400).json({error:'Enter a valid M-Pesa transaction reference.'});
      if(outcome.result!=='updated') return res.status(409).json({error:'Seller payment could not be confirmed. Refresh and try again.'});
      return res.status(200).json({seller_order:outcome.seller_order,message:'Direct customer payment recorded. The funds remain with you; ShoeShop does not collect or pay out this sale.'});
    }
    if(body.action==='order-status') {
      const id=Number(body.seller_order_id), status=clean(body.status,20);
      if(!Number.isSafeInteger(id)||id<1||!['accepted','preparing','ready','delivered','cancelled'].includes(status)) return res.status(400).json({error:'Invalid seller order update.'});
      const [result]=await sql`SELECT marketplace_update_seller_order_status(${seller.id},${id},${status}) AS outcome`;
      const outcome=result?.outcome||{};
      if(outcome.result==='not_found') return res.status(404).json({error:'Seller order not found.'});
      if(outcome.result==='invalid_transition') return res.status(409).json({error:'That order status transition is not allowed.'});
      if(outcome.result==='payment_required') return res.status(409).json({error:'Confirm the customer’s direct payment before preparing, marking ready or delivering this order.'});
      if(outcome.result==='paid_order_support_required') return res.status(409).json({error:'This order is already paid. Contact ShoeShop support to resolve a cancellation or refund; do not cancel it from seller fulfilment.'});
      if(outcome.result!=='updated') return res.status(409).json({error:'The seller order could not be updated. Refresh and try again.'});
      const updated=outcome.seller_order;
      try { await sendCustomerOrderPush(updated.order_id,updated.id,status); }
      catch(pushError) { console.error('Customer order push dispatch failed:',pushError); }
      return res.status(200).json({seller_order:updated,message:status==='delivered'?'Delivery marked successfully. The customer can now see the updated delivery status in order tracking.':'Seller order status updated.'});
    }
    return res.status(400).json({error:'Unknown seller action.'});
  } catch(error) {
    if(error.statusCode) return res.status(error.statusCode).json({error:error.message});
    if(error.code==='23505') return res.status(409).json({error:'This M-Pesa transaction reference has already been used. Check the code and try again.'});
    console.error('Seller marketplace API error:',error);
    return res.status(500).json({error:'The seller marketplace is temporarily unavailable.'});
  }
}
