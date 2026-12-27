import { sql } from '../lib/db.js';
import { getCustomerUserId } from '../lib/customerAuth.js';
import { limitPublicRequest } from '../lib/publicRateLimit.js';

const clean = (value, max = 240) => String(value ?? '').trim().slice(0, max);
const digits = value => String(value ?? '').replace(/[^0-9]/g, '').slice(0, 15);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.query?.resource === 'account') {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'Method not allowed.' });
    }
    try {
      const userId = await getCustomerUserId(req);
      if (!userId) return res.status(401).json({ error: 'Please sign in to view your orders.' });
      const orders = await sql`
        SELECT o.order_number,o.subtotal_kes,o.status,o.payment_status,o.payment_method,o.created_at,o.updated_at,
          COALESCE(json_agg(json_build_object(
            'name',i.product_name,'quantity',i.quantity,'size',i.variant_size,'color',i.variant_color,'unitPrice',i.unit_price_kes,'lineTotal',i.line_total_kes
          )) FILTER (WHERE i.id IS NOT NULL),'[]'::json) AS items,
          COALESCE((SELECT json_agg(json_build_object('status',h.status,'changed_at',h.changed_at) ORDER BY h.changed_at ASC,h.id ASC) FROM order_status_history h WHERE h.order_id=o.id),'[]'::json) AS status_history
        FROM orders o
        LEFT JOIN order_items i ON i.order_id=o.id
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

    const userId = await getCustomerUserId(req);
    const [result] = await sql`
      SELECT place_shop_order(
        ${customerName},${phone},${deliveryLocation},
        ${JSON.stringify(normalized)}::jsonb,${userId}::uuid,${idempotencyKey}::uuid
      ) AS order
    `;

    return res.status(201).json({
      message: 'Your order has been received and the available stock has been reserved. The workshop will contact you to confirm delivery and payment.',
      order: result.order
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
