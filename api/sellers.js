import { sql } from '../lib/db.js';
import { sendCustomerOrderPush } from '../lib/customerPush.js';
import { getCustomerUserId } from '../lib/customerAuth.js';
import { limitPublicRequest } from '../lib/publicRateLimit.js';

const TERMS_VERSION = '2026-12-28-v1';
const clean = (v, max = 240) => String(v ?? '').trim().slice(0, max);
const slugify = v => clean(v, 140).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const phoneValid = v => /^\+?[0-9\s()-]{9,18}$/.test(String(v||'').trim());

async function sellerFor(userId) {
  const [seller] = await sql`SELECT id,user_id,display_name,phone,email,bio,status,terms_version,terms_accepted_at,created_at,business_address,tax_pin,receipt_logo_url,receipt_footer,return_policy FROM marketplace_sellers WHERE user_id=${userId} LIMIT 1`;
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
      const packages = await sql`SELECT code,name,product_limit,fee_kes,billing_type,duration_days FROM marketplace_listing_packages WHERE active=TRUE ORDER BY fee_kes,product_limit`;
      if (!seller) return res.status(200).json({seller:null,packages,subscription:null});
      if (req.query?.report === '1') {
        const start = String(req.query.start || '').slice(0,10);
        const end = String(req.query.end || '').slice(0,10);
        const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value+'T00:00:00Z'));
        if (!validDate(start) || !validDate(end) || start > end) return res.status(400).json({error:'Choose a valid report start and end date.'});
        const [totals] = await sql`SELECT COALESCE(SUM(l.gross_sales_kes),0)::int AS gross_sales_kes, COALESCE(SUM(l.commission_kes),0)::int AS commission_kes, COALESCE(SUM(l.seller_amount_kes),0)::int AS seller_share_kes, COUNT(DISTINCT l.order_id)::int AS paid_orders FROM marketplace_commission_ledger l JOIN orders o ON o.id=l.order_id AND o.payment_status='paid' WHERE l.seller_id=${seller.id} AND l.payout_status NOT IN ('refunded','disputed') AND l.created_at >= ${start}::date AND l.created_at < (${end}::date + interval '1 day')`;
        const monthly = await sql`SELECT to_char(date_trunc('month',l.created_at),'Mon YYYY') AS month, SUM(l.gross_sales_kes)::int AS gross_sales_kes, SUM(l.commission_kes)::int AS commission_kes, SUM(l.seller_amount_kes)::int AS seller_share_kes, COUNT(DISTINCT l.order_id)::int AS paid_orders FROM marketplace_commission_ledger l JOIN orders o ON o.id=l.order_id AND o.payment_status='paid' WHERE l.seller_id=${seller.id} AND l.payout_status NOT IN ('refunded','disputed') AND l.created_at >= ${start}::date AND l.created_at < (${end}::date + interval '1 day') GROUP BY date_trunc('month',l.created_at) ORDER BY date_trunc('month',l.created_at)`;
        const products = await sql`SELECT p.name, SUM(oi.quantity)::int AS units_sold, SUM(oi.line_total_kes)::int AS gross_sales_kes FROM marketplace_commission_ledger l JOIN orders o ON o.id=l.order_id AND o.payment_status='paid' JOIN order_items oi ON oi.order_id=o.id JOIN products p ON p.id=oi.product_id AND p.seller_id=l.seller_id WHERE l.seller_id=${seller.id} AND l.payout_status NOT IN ('refunded','disputed') AND l.created_at >= ${start}::date AND l.created_at < (${end}::date + interval '1 day') GROUP BY p.id,p.name ORDER BY gross_sales_kes DESC`;
        const payoutsInRange = await sql`SELECT id,amount_kes,status,payment_reference,created_at,updated_at FROM marketplace_payout_requests WHERE seller_id=${seller.id} AND created_at >= ${start}::date AND created_at < (${end}::date + interval '1 day') ORDER BY created_at DESC`;
        return res.status(200).json({start,end,totals,monthly,products,payouts:payoutsInRange});
      }
      const notifications = await sql`SELECT id,notification_type,title,message,entity_type,entity_id,read_at,created_at FROM marketplace_seller_notifications WHERE seller_id=${seller.id} ORDER BY created_at DESC LIMIT 50`;
      const [notificationCount] = await sql`SELECT COUNT(*)::int AS unread_count FROM marketplace_seller_notifications WHERE seller_id=${seller.id} AND read_at IS NULL`;
      await sql`UPDATE marketplace_seller_subscriptions SET status='expired' WHERE seller_id=${seller.id} AND status='active' AND expires_at<=NOW()`;
      await sql`UPDATE products SET active=FALSE WHERE seller_id=${seller.id} AND listing_plan_type='subscription' AND listing_status='approved' AND NOT EXISTS (SELECT 1 FROM marketplace_seller_subscriptions ss WHERE ss.seller_id=${seller.id} AND ss.status='active' AND ss.expires_at>NOW())`;
      const [subscription] = await sql`SELECT id,plan_code,started_at,expires_at,status FROM marketplace_seller_subscriptions WHERE seller_id=${seller.id} AND status='active' AND expires_at>NOW() ORDER BY expires_at DESC LIMIT 1`;
      const products = await sql`SELECT id,slug,name,category,description,CASE WHEN original_price_kes IS NOT NULL AND promotion_starts_at<=NOW() AND promotion_ends_at>NOW() THEN price_kes ELSE COALESCE(original_price_kes,price_kes) END AS price_kes,price_kes AS promotion_price_kes,original_price_kes,promotion_starts_at,promotion_ends_at,(original_price_kes IS NOT NULL AND promotion_starts_at<=NOW() AND promotion_ends_at>NOW()) AS promotion_active,image_url,listing_status,listing_fee_kes,listing_payment_status,listing_plan_type,listing_review_note,created_at FROM products WHERE seller_id=${seller.id} ORDER BY created_at DESC`;
      await sql`INSERT INTO marketplace_seller_orders(order_id,seller_id)
        SELECT DISTINCT oi.order_id,p.seller_id FROM order_items oi JOIN products p ON p.id=oi.product_id
        WHERE p.seller_id=${seller.id} ON CONFLICT(order_id,seller_id) DO NOTHING`;
      const orders = await sql`SELECT so.id,so.order_id,so.status AS seller_status,so.created_at,o.order_number,o.customer_name,o.phone,o.delivery_location,o.status AS order_status,o.payment_status,o.created_at AS order_created_at,
        COALESCE(json_agg(json_build_object('name',oi.product_name,'quantity',oi.quantity,'size',oi.variant_size,'color',oi.variant_color,'unitPrice',oi.unit_price_kes,'lineTotal',oi.line_total_kes)) FILTER (WHERE oi.id IS NOT NULL),'[]'::json) AS items,
        COALESCE(SUM(oi.line_total_kes),0)::int AS gross_sales_kes
        FROM marketplace_seller_orders so JOIN orders o ON o.id=so.order_id
        JOIN order_items oi ON oi.order_id=o.id JOIN products p ON p.id=oi.product_id AND p.seller_id=so.seller_id
        WHERE so.seller_id=${seller.id} GROUP BY so.id,o.id ORDER BY o.created_at DESC LIMIT 200`;
      const payments = await sql`SELECT lp.id,lp.package_code,p.name AS package_name,lp.amount_kes,lp.payment_status,lp.payment_reference,lp.verified_at,lp.created_at,lp.product_ids,p.product_limit,p.billing_type,p.duration_days FROM marketplace_listing_payments lp JOIN marketplace_listing_packages p ON p.code=lp.package_code WHERE lp.seller_id=${seller.id} ORDER BY lp.created_at DESC`;
      const payouts = await sql`SELECT id,amount_kes,phone,status,admin_note,payment_reference,created_at,updated_at FROM marketplace_payout_requests WHERE seller_id=${seller.id} ORDER BY created_at DESC LIMIT 50`;
      const [earnings] = await sql`SELECT
        COALESCE(SUM(l.gross_sales_kes),0)::int AS gross_sales_kes,
        COALESCE(SUM(l.commission_kes),0)::int AS commission_kes,
        COALESCE(SUM(l.seller_amount_kes),0)::int AS seller_amount_kes,
        COALESCE(SUM(l.seller_amount_kes) FILTER (WHERE l.payout_status='eligible'),0)::int AS available_kes,
        COALESCE(SUM(l.seller_amount_kes) FILTER (WHERE l.payout_status='paid'),0)::int AS paid_out_kes
        FROM marketplace_commission_ledger l
        JOIN orders o ON o.id=l.order_id
        WHERE l.seller_id=${seller.id} AND o.payment_status='paid'
          AND l.payout_status NOT IN ('refunded','disputed')`;
      const [analytics] = await sql`SELECT
        COUNT(*)::int AS total_orders,
        COUNT(*) FILTER (WHERE status='pending')::int AS pending_orders,
        COUNT(*) FILTER (WHERE status IN ('accepted','preparing','ready'))::int AS processing_orders,
        COUNT(*) FILTER (WHERE status='delivered')::int AS delivered_orders,
        COUNT(*) FILTER (WHERE status='cancelled')::int AS cancelled_orders
        FROM marketplace_seller_orders WHERE seller_id=${seller.id}`;
      const topProducts = await sql`SELECT p.id,p.name,
        COALESCE(SUM(oi.quantity),0)::int AS units_sold,
        COALESCE(SUM(oi.line_total_kes),0)::int AS gross_sales_kes
        FROM marketplace_commission_ledger l
        JOIN orders o ON o.id=l.order_id AND o.payment_status='paid'
        JOIN order_items oi ON oi.order_id=o.id
        JOIN products p ON p.id=oi.product_id AND p.seller_id=l.seller_id
        WHERE l.seller_id=${seller.id} AND l.payout_status NOT IN ('refunded','disputed')
        GROUP BY p.id,p.name ORDER BY gross_sales_kes DESC LIMIT 5`;
      const monthlySales = await sql`WITH months AS (
        SELECT generate_series(date_trunc('month',CURRENT_DATE)-interval '5 months',
          date_trunc('month',CURRENT_DATE),interval '1 month') AS month_start
      ), totals AS (
        SELECT date_trunc('month',l.created_at) AS month_start,
          SUM(l.gross_sales_kes)::int AS gross_sales_kes,
          SUM(l.commission_kes)::int AS commission_kes,
          SUM(l.seller_amount_kes)::int AS seller_amount_kes
        FROM marketplace_commission_ledger l
        JOIN orders o ON o.id=l.order_id AND o.payment_status='paid'
        WHERE l.seller_id=${seller.id} AND l.payout_status NOT IN ('refunded','disputed')
          AND l.created_at>=date_trunc('month',CURRENT_DATE)-interval '5 months'
        GROUP BY 1
      )
      SELECT to_char(m.month_start,'Mon YYYY') AS month,
        COALESCE(t.gross_sales_kes,0)::int AS gross_sales_kes,
        COALESCE(t.commission_kes,0)::int AS commission_kes,
        COALESCE(t.seller_amount_kes,0)::int AS seller_amount_kes
      FROM months m LEFT JOIN totals t USING(month_start) ORDER BY m.month_start`;
      const analyticsPayload = {
        ...analytics,
        top_products: topProducts,
        monthly_sales: monthlySales
      };
      return res.status(200).json({seller,packages,products,orders,payments,payouts,earnings,analytics:analyticsPayload,subscription,notifications,unread_notifications:notificationCount?.unread_count||0});
    }

    if (!await limitPublicRequest(req,res,{scope:'seller-marketplace',maxAttempts:20})) return;
    const body=req.body||{};
    if (body.action==='register') {
      const existing=await sellerFor(userId);
      if (existing) return res.status(409).json({error:'A seller application already exists for this account.'});
      const name=clean(body.display_name,120), phone=clean(body.phone,30), email=clean(body.email,180), bio=clean(body.bio,1000);
      if(name.length<2||!phoneValid(phone)) return res.status(400).json({error:'Enter a shop name and a valid contact phone number.'});
      if(body.terms_version!==TERMS_VERSION||body.accept_terms!==true) return res.status(400).json({error:'You must accept the current seller terms before applying.'});
      const [seller]=await sql`INSERT INTO marketplace_sellers(user_id,display_name,phone,email,bio,terms_version) VALUES(${userId},${name},${phone},${email},${bio},${TERMS_VERSION}) RETURNING id,user_id,display_name,phone,email,bio,status,terms_version,terms_accepted_at,created_at`;
      return res.status(201).json({seller,message:'Your seller application has been submitted for administrator review.'});
    }
    const seller=await sellerFor(userId);
    if(!seller) return res.status(403).json({error:'Submit a seller application before using seller tools.'});
    if(body.action==='notification-read') {
      const id=Number(body.notification_id);
      if(!Number.isSafeInteger(id)||id<1) return res.status(400).json({error:'Choose a valid notification.'});
      const [notification]=await sql`UPDATE marketplace_seller_notifications SET read_at=COALESCE(read_at,NOW()) WHERE id=${id} AND seller_id=${seller.id} RETURNING id,read_at`;
      if(!notification) return res.status(404).json({error:'Notification not found.'});
      return res.status(200).json({notification,message:'Notification marked as read.'});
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
      const validLogoUrl=!receiptLogoUrl||/^https:\/\//i.test(receiptLogoUrl); const validLogoUpload=/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(receiptLogoUrl)&&receiptLogoUrl.length<=205000; if(!validLogoUrl&&!validLogoUpload) return res.status(400).json({error:'Upload a PNG, JPG or WebP logo up to 150 KB, or use a secure HTTPS image URL.'});
      if(taxPin && !/^[A-Z0-9-]{4,40}$/.test(taxPin)) return res.status(400).json({error:'Enter a valid-looking tax PIN or leave it blank.'});
      const [updated]=await sql`UPDATE marketplace_sellers SET business_address=${businessAddress},tax_pin=${taxPin},receipt_logo_url=${receiptLogoUrl},receipt_footer=${receiptFooter},return_policy=${returnPolicy},updated_at=NOW() WHERE id=${seller.id} RETURNING id,business_address,tax_pin,receipt_logo_url,receipt_footer,return_policy`;
      return res.status(200).json({seller:updated,message:'Receipt settings saved.'});
    }
    if(seller.status!=='approved') return res.status(403).json({error:seller.status==='suspended'?'Your seller account is suspended. Contact the administrator.':'Your seller application must be approved before you can list products.'});

    if(body.action==='listing-payment') {
      const code=clean(body.package_code,40);
      const [pack]=await sql`SELECT code,name,product_limit,fee_kes,billing_type,duration_days FROM marketplace_listing_packages WHERE code=${code} AND active=TRUE`;
      if(!pack) return res.status(400).json({error:'Choose an available listing plan.'});
      if(pack.billing_type==='one_time') {
        const [activeSub]=await sql`SELECT id FROM marketplace_seller_subscriptions WHERE seller_id=${seller.id} AND status='active' AND expires_at>NOW() LIMIT 1`;
        if(activeSub) return res.status(409).json({error:'Your subscription already covers unlimited listings. You do not need to pay per product until it expires.'});
      }
      const [payment]=await sql`INSERT INTO marketplace_listing_payments(seller_id,package_code,amount_kes) VALUES(${seller.id},${pack.code},${pack.fee_kes}) RETURNING id,package_code,amount_kes,payment_status,created_at`;
      return res.status(201).json({payment,paybill_phone:'+254718896349',message:pack.billing_type==='subscription'?'Send the exact subscription amount to the marketplace M-Pesa number, then submit the M-Pesa transaction code. The subscription starts after administrator verification.':'Send the exact per-product amount to the marketplace M-Pesa number, then submit the M-Pesa transaction code for administrator verification.'});
    }
    if(body.action==='submit-reference') {
      const id=Number(body.payment_id), reference=clean(body.payment_reference,80).toUpperCase();
      if(!Number.isSafeInteger(id)||id<1||reference.length<6) return res.status(400).json({error:'Enter a valid payment and M-Pesa transaction code.'});
      const [payment]=await sql`UPDATE marketplace_listing_payments SET payment_reference=${reference},payment_method='mpesa',payment_status='pending' WHERE id=${id} AND seller_id=${seller.id} AND payment_status<>'paid' RETURNING id,payment_status,payment_reference`;
      if(!payment) return res.status(404).json({error:'Listing payment was not found or has already been verified.'});
      return res.status(200).json({payment,message:'Payment reference submitted. The administrator must verify it before your product can be published.'});
    }
    if(body.action==='product') {
      const paymentId=Number(body.payment_id), name=clean(body.name,140), category=clean(body.category,60), price=Number(body.price_kes);
      const originalPrice=body.original_price_kes===''||body.original_price_kes==null?null:Number(body.original_price_kes);
      const promoStart=body.promotion_starts_at?new Date(body.promotion_starts_at):null, promoEnd=body.promotion_ends_at?new Date(body.promotion_ends_at):null;
      const description=clean(body.description,2000), image=clean(body.image_url,250000), stock=body.stock_quantity===''||body.stock_quantity==null?null:Number(body.stock_quantity);
      if(name.length<2||!category||!Number.isSafeInteger(price)||price<1||(stock!==null&&(!Number.isSafeInteger(stock)||stock<0))) return res.status(400).json({error:'Enter a product name, category, valid price and stock quantity.'});
      if(originalPrice!==null&&(!Number.isSafeInteger(originalPrice)||originalPrice<=price||!promoStart||!promoEnd||Number.isNaN(promoStart.getTime())||Number.isNaN(promoEnd.getTime())||promoEnd<=promoStart)) return res.status(400).json({error:'A promotion needs an original price higher than the selling price and a valid start and end date/time.'});
      if(originalPrice===null&&(body.promotion_starts_at||body.promotion_ends_at)) return res.status(400).json({error:'Enter an original price before setting a promotion period.'});
      const secureImageUrl=!image||/^https:\/\//i.test(image); const uploadedImage=/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image)&&image.length<=250000&&Math.floor((image.split(',')[1]?.length||0)*3/4)<=180*1024; if(!secureImageUrl&&!uploadedImage) return res.status(400).json({error:'Upload a PNG, JPG or WebP photo up to 180 KB, or use a secure HTTPS image URL.'});
      const [subscription]=await sql`SELECT id FROM marketplace_seller_subscriptions WHERE seller_id=${seller.id} AND status='active' AND expires_at>NOW() ORDER BY expires_at DESC LIMIT 1`;
      let payment=null,planType='subscription',listingFee=0;
      if(!subscription) {
        if(!Number.isSafeInteger(paymentId)||paymentId<1) return res.status(403).json({error:'Choose a verified Pay per product payment or activate a subscription first.'});
        payment=(await sql`SELECT lp.id,lp.package_code,lp.payment_status,lp.amount_kes,p.product_limit,p.billing_type,cardinality(lp.product_ids) AS used FROM marketplace_listing_payments lp JOIN marketplace_listing_packages p ON p.code=lp.package_code WHERE lp.id=${paymentId} AND lp.seller_id=${seller.id} FOR UPDATE`)[0];
        if(!payment||payment.payment_status!=='paid'||payment.billing_type!=='one_time') return res.status(403).json({error:'A verified Pay per product payment is required.'});
        if(Number(payment.used)>=Number(payment.product_limit)) return res.status(409).json({error:'This payment has already been used for a product listing.'});
        planType='one_time';listingFee=payment.amount_kes;
      }
      const slug=slugify(name)+'-'+Date.now().toString(36);
      const [product]=await sql`INSERT INTO products(slug,name,category,description,price_kes,original_price_kes,promotion_starts_at,promotion_ends_at,tag,tone,image_url,stock_quantity,active,seller_id,listing_status,listing_fee_kes,listing_payment_status,listing_plan_type) VALUES(${slug},${name},${category},${description},${price},${originalPrice},${promoStart},${promoEnd},'Seller listing','tan',${image||null},${stock},FALSE,${seller.id},'pending_review',${listingFee},'paid',${planType}) RETURNING id,slug,name,category,price_kes,original_price_kes,promotion_starts_at,promotion_ends_at,listing_status`;
      if(payment) await sql`UPDATE marketplace_listing_payments SET product_ids=array_append(product_ids,${product.id}) WHERE id=${payment.id}`;
      return res.status(201).json({product,message:'Product submitted. It will appear publicly after administrator approval.'});
    }
    if(body.action==='order-status') {
      const id=Number(body.seller_order_id), status=clean(body.status,20);
      const transitions={pending:['accepted','cancelled'],accepted:['preparing','cancelled'],preparing:['ready','cancelled'],ready:['delivered','cancelled']};
      if(!Number.isSafeInteger(id)||id<1||!['accepted','preparing','ready','delivered','cancelled'].includes(status)) return res.status(400).json({error:'Invalid seller order update.'});
      const [current]=await sql`SELECT id,status FROM marketplace_seller_orders WHERE id=${id} AND seller_id=${seller.id}`;
      if(!current) return res.status(404).json({error:'Seller order not found.'});
      if(!(transitions[current.status]||[]).includes(status)) return res.status(409).json({error:'That order status transition is not allowed.'});
      const [updated]=await sql`UPDATE marketplace_seller_orders SET status=${status},updated_at=NOW() WHERE id=${id} AND seller_id=${seller.id} RETURNING id,order_id,status`;
      await sql`INSERT INTO marketplace_seller_order_history(seller_order_id,status) VALUES(${id},${status})`;
      try { await sendCustomerOrderPush(updated.order_id,updated.id,status); }
      catch(pushError) { console.error('Customer order push dispatch failed:',pushError); }
      return res.status(200).json({seller_order:updated,message:status==='delivered'?'Delivery marked by seller. The administrator must complete the marketplace order before the seller balance is released.':'Seller order status updated.'});
    }
    if(body.action==='payout') {
      const amount=Number(body.amount_kes), phone=clean(body.phone,30);
      if(!Number.isSafeInteger(amount)||amount<1||!phoneValid(phone)) return res.status(400).json({error:'Enter a valid withdrawal amount and M-Pesa phone number.'});
      const [balance]=await sql`SELECT COALESCE(SUM(seller_amount_kes),0)::int AS available FROM marketplace_commission_ledger WHERE seller_id=${seller.id} AND payout_status='eligible'`;
      const [pending]=await sql`SELECT COALESCE(SUM(amount_kes),0)::int AS pending FROM marketplace_payout_requests WHERE seller_id=${seller.id} AND status IN ('pending','approved')`;
      const available=Number(balance.available);
      if(Number(pending.pending)>0) return res.status(409).json({error:'You already have a pending or approved withdrawal. Wait for it to be processed before requesting another.'});
      if(amount!==available||available<1) return res.status(409).json({error:'For now, withdrawals must be requested for the full available completed-sale balance. Refresh your balance and try again.'});
      const [request]=await sql`INSERT INTO marketplace_payout_requests(seller_id,amount_kes,phone) VALUES(${seller.id},${amount},${phone}) RETURNING id,amount_kes,phone,status,created_at`;
      await sql`UPDATE marketplace_commission_ledger SET payout_status='requested',payout_requested_at=NOW() WHERE seller_id=${seller.id} AND payout_status='eligible'`;
      return res.status(201).json({request,message:'Withdrawal request submitted. The administrator will review and process it.'});
    }
    return res.status(400).json({error:'Unknown seller action.'});
  } catch(error) {
    if(error.statusCode) return res.status(error.statusCode).json({error:error.message});
    console.error('Seller marketplace API error:',error);
    return res.status(500).json({error:'The seller marketplace is temporarily unavailable.'});
  }
}
