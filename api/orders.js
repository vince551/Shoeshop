import { sql } from '../lib/db.js';
import { getCustomerUserId } from '../lib/customerAuth.js';
import { limitPublicRequest } from '../lib/publicRateLimit.js';

const clean = (value, max = 240) => String(value ?? '').trim().slice(0, max);
const digits = value => String(value ?? '').replace(/[^0-9]/g, '').slice(0, 15);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.query?.resource === 'push') {
    try {
      if(req.method==='GET') {
        return res.status(200).json({enabled:Boolean(process.env.VAPID_PUBLIC_KEY),public_key:process.env.VAPID_PUBLIC_KEY||null});
      }
      if(req.method!=='POST') {
        res.setHeader('Allow','GET, POST');
        return res.status(405).json({error:'Method not allowed.'});
      }
      const userId=await getCustomerUserId(req);
      if(!userId)return res.status(401).json({error:'Please sign in to manage push notifications.'});
      if(!process.env.VAPID_PUBLIC_KEY||!process.env.VAPID_PRIVATE_KEY||!process.env.VAPID_SUBJECT)
        return res.status(503).json({error:'Browser notifications are not configured yet.'});
      const body=req.body||{};
      if(body.action==='subscribe') {
        const sub=body.subscription||{};
        const endpoint=String(sub.endpoint||'');
        const p256dh=String(sub.keys?.p256dh||''), auth=String(sub.keys?.auth||'');
        let pushHost='';try{pushHost=new URL(endpoint).hostname.toLowerCase()}catch{}
        const trustedPushHost=pushHost==='fcm.googleapis.com'||pushHost==='web.push.apple.com'||pushHost.endsWith('.push.services.mozilla.com')||pushHost==='push.services.mozilla.com'||pushHost.endsWith('.notify.windows.com');
        if(!endpoint.startsWith('https://')||endpoint.length>3000||!trustedPushHost||!p256dh||!auth||p256dh.length>500||auth.length>500)
          return res.status(400).json({error:'Invalid browser push subscription.'});
        await sql`INSERT INTO marketplace_customer_push_subscriptions(user_id,endpoint,p256dh,auth)
          VALUES(${userId},${endpoint},${p256dh},${auth})
          ON CONFLICT(endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth,updated_at=NOW()`;
        return res.status(200).json({subscribed:true});
      }
      if(body.action==='unsubscribe') {
        const endpoint=String(body.endpoint||'');
        if(!endpoint.startsWith('https://')||endpoint.length>3000)return res.status(400).json({error:'Invalid browser push endpoint.'});
        await sql`DELETE FROM marketplace_customer_push_subscriptions WHERE user_id=${userId} AND endpoint=${endpoint}`;
        return res.status(200).json({subscribed:false});
      }
      return res.status(400).json({error:'Unsupported push notification action.'});
    } catch(error) {
      if(error.statusCode)return res.status(error.statusCode).json({error:error.message});
      console.error('Customer push subscription error:',error);
      return res.status(500).json({error:'Unable to update browser notifications.'});
    }
  }

  if (req.query?.resource === 'notifications') {
    try {
      const userId = await getCustomerUserId(req);
      if (!userId) return res.status(401).json({ error: 'Please sign in to view notifications.' });
      if (req.method === 'GET') {
        const notifications = await sql`
          SELECT n.id,n.order_id,n.seller_order_id,n.status,n.title,n.message,n.created_at,n.read_at,
            o.order_number,o.phone
          FROM marketplace_customer_order_notifications n
          JOIN orders o ON o.id=n.order_id
          WHERE o.customer_user_id=${userId}
          ORDER BY n.created_at DESC,n.id DESC
          LIMIT 100
        `;
        const [counts] = await sql`
          SELECT COUNT(*)::int AS total_count,
            COUNT(*) FILTER (WHERE n.read_at IS NULL)::int AS unread_count
          FROM marketplace_customer_order_notifications n
          JOIN orders o ON o.id=n.order_id
          WHERE o.customer_user_id=${userId}
        `;
        return res.status(200).json({ notifications, ...counts });
      }
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST');
        return res.status(405).json({ error: 'Method not allowed.' });
      }
      const body=req.body||{}, action=String(body.action||'');
      const id=Number(body.notification_id);
      if (action==='read' || action==='unread') {
        if (!Number.isSafeInteger(id)||id<1) return res.status(400).json({error:'Choose a valid notification.'});
        const [updated]=await sql`
          UPDATE marketplace_customer_order_notifications n
          SET read_at=CASE WHEN ${action==='read'} THEN NOW() ELSE NULL END
          FROM orders o
          WHERE n.order_id=o.id AND o.customer_user_id=${userId} AND n.id=${id}
          RETURNING n.id,n.read_at
        `;
        if(!updated)return res.status(404).json({error:'Notification not found.'});
        return res.status(200).json({notification:updated});
      }
      if(action==='read-all') {
        const [result]=await sql`
          WITH updated AS (
            UPDATE marketplace_customer_order_notifications n SET read_at=NOW()
            FROM orders o WHERE n.order_id=o.id AND o.customer_user_id=${userId} AND n.read_at IS NULL
            RETURNING n.id
          ) SELECT COUNT(*)::int AS updated_count FROM updated
        `;
        return res.status(200).json({updated_count:result.updated_count});
      }
      if(action==='delete') {
        if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a valid notification.'});
        const [deleted]=await sql`
          DELETE FROM marketplace_customer_order_notifications n USING orders o
          WHERE n.order_id=o.id AND o.customer_user_id=${userId} AND n.id=${id}
          RETURNING n.id
        `;
        if(!deleted)return res.status(404).json({error:'Notification not found.'});
        return res.status(200).json({deleted:true});
      }
      if(action==='clear-read' || action==='clear-unread' || action==='clear-all') {
        const [result]=await sql`
          WITH deleted AS (
            DELETE FROM marketplace_customer_order_notifications n USING orders o
            WHERE n.order_id=o.id AND o.customer_user_id=${userId}
              AND (${action==='clear-all'} OR (${action==='clear-read'} AND n.read_at IS NOT NULL) OR (${action==='clear-unread'} AND n.read_at IS NULL))
            RETURNING n.id
          ) SELECT COUNT(*)::int AS deleted_count FROM deleted
        `;
        return res.status(200).json({deleted_count:result.deleted_count});
      }
      return res.status(400).json({error:'Unsupported notification action.'});
    } catch(error) {
      if(error.statusCode)return res.status(error.statusCode).json({error:error.message});
      console.error('Customer notifications error:',error);
      return res.status(500).json({error:'Unable to update notifications right now.'});
    }
  }

  if (req.query?.resource === 'account') {
    try {
      const userId = await getCustomerUserId(req);
      if (!userId) return res.status(401).json({ error: 'Please sign in to view your orders.' });
      if (req.method === 'POST') {
        const body=req.body||{};
        if (body.action !== 'cancel') return res.status(400).json({error:'Unsupported order action.'});
        const id=Number(body.order_id);
        if (!Number.isSafeInteger(id)||id<1) return res.status(400).json({error:'Choose a valid order.'});
        const [result]=await sql`
          WITH owned AS MATERIALIZED (
            SELECT id,status,payment_status,order_number
            FROM orders
            WHERE id=${id} AND customer_user_id=${userId}
            FOR UPDATE
          ), changed AS MATERIALIZED (
            SELECT set_shop_order_status(id,'cancelled') AS order
            FROM owned
            WHERE status NOT IN ('cancelled','completed')
              AND payment_status <> 'paid'
          )
          SELECT
            (SELECT order FROM changed) AS order,
            (SELECT status FROM owned) AS existing_status,
            (SELECT payment_status FROM owned) AS existing_payment_status,
            (SELECT order_number FROM owned) AS order_number
        `;
        if(!result?.order){
          if(!result?.order_number)return res.status(404).json({error:'Order not found in your account.'});
          if(['cancelled','completed'].includes(String(result.existing_status||'').toLowerCase()))return res.status(409).json({error:'This order can no longer be cancelled.'});
          if(String(result.existing_payment_status||'').toLowerCase()==='paid')return res.status(409).json({error:'This order has been paid. Please contact Shoeshop to arrange a refund before cancellation.'});
          return res.status(409).json({error:'The order could not be cancelled. Please refresh and try again.'});
        }
        return res.status(200).json({order:result.order});
      }
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET, POST');
        return res.status(405).json({ error: 'Method not allowed.' });
      }
      const orders = await sql`
        SELECT o.id,o.order_number,o.customer_name,o.phone,o.delivery_location,o.subtotal_kes,o.status,o.payment_status,o.payment_method,o.payment_reference,o.created_at,o.updated_at,
          COALESCE(json_agg(json_build_object(
            'name',i.product_name,'slug',p.slug,'quantity',i.quantity,'size',i.variant_size,'color',i.variant_color,'unitPrice',i.unit_price_kes,'lineTotal',i.line_total_kes,'sellerName',COALESCE(ms.display_name,'ShoeShop Store'),'marketplaceListing',(p.seller_id IS NOT NULL),'sellerFulfilmentStatus',so.status,'sellerPaymentStatus',so.payment_status,'sellerRefundReference',so.refund_reference,'deliveryMethod',so.delivery_method,'deliveryFeeKes',so.delivery_fee_kes,'deliveryArea',so.delivery_area,'deliveryNote',so.delivery_note,'courierName',so.courier_name,'trackingReference',so.tracking_reference,'dispatchedAt',so.dispatched_at,'deliveredAt',so.delivered_at,'collectionInstructions',so.collection_instructions,'sellerStatusHistory',COALESCE((SELECT json_agg(json_build_object('status',sh.status,'changedAt',sh.changed_at) ORDER BY sh.changed_at ASC,sh.id ASC) FROM marketplace_seller_order_history sh WHERE sh.seller_order_id=so.id),'[]'::json)
          )) FILTER (WHERE i.id IS NOT NULL),'[]'::json) AS items,
          COALESCE((SELECT json_agg(json_build_object('status',h.status,'changed_at',h.changed_at) ORDER BY h.changed_at ASC,h.id ASC) FROM order_status_history h WHERE h.order_id=o.id),'[]'::json) AS status_history
        FROM orders o
        LEFT JOIN order_items i ON i.order_id=o.id
        LEFT JOIN products p ON p.id=i.product_id
        LEFT JOIN marketplace_sellers ms ON ms.id=p.seller_id
        LEFT JOIN marketplace_seller_orders so ON so.order_id=o.id AND so.seller_id=p.seller_id
        WHERE o.customer_user_id=${userId}
        GROUP BY o.id
        ORDER BY o.created_at DESC
        LIMIT 100
      `;
      const requests = await sql`
        SELECT sr.request_number,sr.request_type,sr.status,sr.created_at,sr.updated_at,
          sr.quote_amount_kes,sr.quote_note,sr.quote_sent_at,sr.customer_decision,sr.customer_decided_at,
          sr.service_type,sr.shoe_style,sr.shoe_size,
          COALESCE((SELECT json_agg(json_build_object('status',h.status,'changed_at',h.changed_at) ORDER BY h.changed_at ASC,h.id ASC)
            FROM service_request_status_history h WHERE h.service_request_id=sr.id),'[]'::json) AS status_history
        FROM service_requests sr
        WHERE sr.customer_user_id=${userId}
        ORDER BY sr.created_at DESC
        LIMIT 100
      `;
      return res.status(200).json({ orders, requests });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      console.error('Customer order history error:', error);
      return res.status(500).json({ error: 'Unable to load your order history right now.' });
    }
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  if (!await limitPublicRequest(req, res, { scope: 'checkout', maxAttempts: 10 })) return;

  try {
    const body = req.body || {};
    const customer = body.customer || {};
    const customerName = clean(customer.name, 120);
    const phone = clean(customer.phone, 40);
    const deliveryLocation = clean(customer.location, 180);
    const items = Array.isArray(body.items) ? body.items : [];
    const idempotencyKey = clean(req.headers['idempotency-key'], 36);
    if (!UUID_PATTERN.test(idempotencyKey)) {
      return res.status(400).json({ error: 'Your checkout session is missing a valid request key. Refresh the page and try again.' });
    }

    if (customerName.length < 2 || digits(phone).length < 7 || deliveryLocation.length < 2) {
      return res.status(400).json({ error: 'Enter your full name, a valid phone number and a delivery location.' });
    }
    if (items.length < 1 || items.length > 20) {
      return res.status(400).json({ error: 'Your bag must contain between 1 and 20 product types.' });
    }

    const normalized = items.map(item => ({
      slug: clean(item.slug, 100),
      size: clean(item.size, 20) || null,
      color: clean(item.color, 40) || null,
      quantity: Number(item.quantity)
    }));

    if (normalized.some(item => !item.slug || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10 || (!!item.size !== !!item.color))) {
      return res.status(400).json({ error: 'One or more cart items are invalid.' });
    }

    const sellerDelivery = Array.isArray(body.sellerDelivery) ? body.sellerDelivery.map(choice => ({
      seller_id: Number(choice?.sellerId),
      method: clean(choice?.method, 30)
    })) : [];
    if (sellerDelivery.some(choice => !Number.isSafeInteger(choice.seller_id) || choice.seller_id < 1 || !['seller_delivery','collection'].includes(choice.method))) {
      return res.status(400).json({ error: 'Choose a valid delivery arrangement for every independent seller.' });
    }

    const userId = await getCustomerUserId(req);
    if (!userId) return res.status(401).json({ error: 'Please sign in or create a customer account before placing an order.' });
    const [result] = await sql`
      SELECT place_shop_order_with_delivery(
        ${customerName},${phone},${deliveryLocation},
        ${JSON.stringify(normalized)}::jsonb,${userId}::uuid,${idempotencyKey}::uuid,
        ${JSON.stringify(sellerDelivery)}::jsonb
      ) AS order
    `;
    const [sellerPaymentRows] = await sql`
      SELECT COALESCE(json_agg(json_build_object(
        'sellerId',s.id,'sellerName',s.display_name,'paymentDetails',CASE WHEN s.payment_details_status='approved' THEN s.payment_details ELSE '{}'::jsonb END,'mpesaNumber',CASE WHEN s.payment_details_status='approved' THEN s.mpesa_number ELSE NULL END,
        'contactPhone',s.phone,'amountKes',totals.amount_kes+COALESCE(so.delivery_fee_kes,0),
        'productAmountKes',totals.amount_kes,'deliveryMethod',so.delivery_method,
        'deliveryFeeKes',COALESCE(so.delivery_fee_kes,0),'deliveryArea',so.delivery_area,
        'collectionInstructions',so.collection_instructions
      ) ORDER BY s.display_name),'[]'::json) AS seller_payments
      FROM marketplace_sellers s
      JOIN (
        SELECT p.seller_id,SUM(oi.line_total_kes)::int AS amount_kes
        FROM order_items oi
        JOIN products p ON p.id=oi.product_id
        WHERE oi.order_id=${result.order.id} AND p.seller_id IS NOT NULL
        GROUP BY p.seller_id
      ) totals ON totals.seller_id=s.id
      JOIN marketplace_seller_orders so ON so.order_id=${result.order.id} AND so.seller_id=s.id
      WHERE s.status='approved'
    `;

    const [ownerProductTotals] = await sql`
      SELECT COALESCE(SUM(oi.line_total_kes),0)::int AS amount_kes
      FROM order_items oi
      JOIN products p ON p.id=oi.product_id
      WHERE oi.order_id=${result.order.id} AND p.seller_id IS NULL
    `;
    const ownerAmountKes=Number(ownerProductTotals?.amount_kes)||0;
    const ownerPaybillNumber=clean(process.env.SHOESHOP_PAYBILL_NUMBER,30);
    const ownerPayment=ownerAmountKes>0?{
      amountKes:ownerAmountKes,
      paybillNumber:ownerPaybillNumber||null,
      accountReference:('ORD-'+String(result.order.order_number||'')).slice(0,30),
      accountName:clean(process.env.SHOESHOP_PAYBILL_ACCOUNT_NAME,120)||null,
      configured:Boolean(ownerPaybillNumber)
    }:null;

    const [deliveryTotals] = await sql`
      SELECT COALESCE(SUM(delivery_fee_kes),0)::int AS delivery_total_kes
      FROM marketplace_seller_orders WHERE order_id=${result.order.id}
    `;
    const deliveryTotalKes = Number(deliveryTotals?.delivery_total_kes)||0;
    return res.status(201).json({
      message: 'Your order has been received and stock has been reserved. Each marketplace seller receives their product and delivery payment directly; ShoeShop does not collect or split seller payments.',
      order: {...result.order,deliveryTotalKes,totalKes:Number(result.order.subtotalKes||0)+deliveryTotalKes},
      sellerPayments: sellerPaymentRows?.seller_payments || [],
      ownerPayment
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    console.error('Order submission error:', error);
    const clientErrors = ['22023', 'P0001', 'P0002'];
    if (clientErrors.includes(error.code)) {
      return res.status(error.code === 'P0002' ? 404 : 409).json({ error: error.message });
    }
    return res.status(500).json({ error: 'We could not submit your order right now. Please try again.' });
  }
}
