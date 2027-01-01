import { sql } from '../lib/db.js';
import { limitPublicRequest } from '../lib/publicRateLimit.js';

const clean = (value, max = 120) => String(value ?? '').trim().slice(0, max);
const digits = value => String(value ?? '').replace(/[^0-9]/g, '').slice(0, 15);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  if (!await limitPublicRequest(req, res, { scope: 'tracking', maxAttempts: 30 })) return;

  try {
    const phone = digits(req.body?.phone);

    if (req.body?.kind === 'service') {
      const requestNumber = clean(req.body?.requestNumber, 50).toUpperCase();
      if (!/^SR-[A-Z0-9]+-[A-Z0-9]{4}$/.test(requestNumber) || phone.length < 7) {
        return res.status(400).json({ error: 'Enter a valid service request reference and the phone number used when submitting it.' });
      }

      if (['accept', 'decline'].includes(req.body?.decision)) {
        const decision = req.body.decision === 'accept' ? 'accepted' : 'declined';
        const [updated] = await sql`
          UPDATE service_requests
          SET customer_decision=${decision}, customer_decided_at=NOW(),
              status=${decision}, updated_at=NOW()
          WHERE request_number=${requestNumber}
            AND regexp_replace(phone, '[^0-9]', '', 'g')=${phone}
            AND quote_amount_kes IS NOT NULL
            AND status='quoted'
            AND customer_decision='pending'
          RETURNING id
        `;
        if (!updated) {
          return res.status(409).json({ error: 'This quotation could not be updated. Check the reference and phone number, or contact the workshop if you have already responded.' });
        }
        const [request] = await sql`
          SELECT request_number,request_type,status,quote_amount_kes,quote_note,quote_sent_at,
            customer_decision,customer_decided_at,created_at,
            COALESCE((SELECT json_agg(json_build_object('status',h.status,'changed_at',h.changed_at) ORDER BY h.changed_at ASC,h.id ASC)
              FROM service_request_status_history h WHERE h.service_request_id=service_requests.id),'[]'::json) AS status_history
          FROM service_requests WHERE id=${updated.id}
        `;
        return res.status(200).json({ request, message: decision === 'accepted' ? 'Quotation accepted. The workshop will contact you about the next steps.' : 'Quotation declined. The workshop has been notified.' });
      }

      const [request] = await sql`
        SELECT request_number,request_type,status,quote_amount_kes,quote_note,quote_sent_at,
          customer_decision,created_at,
          COALESCE((SELECT json_agg(json_build_object('status',h.status,'changed_at',h.changed_at) ORDER BY h.changed_at ASC,h.id ASC) FROM service_request_status_history h WHERE h.service_request_id=service_requests.id),'[]'::json) AS status_history
        FROM service_requests
        WHERE request_number=${requestNumber}
          AND regexp_replace(phone, '[^0-9]', '', 'g')=${phone}
        LIMIT 1
      `;
      if (!request) return res.status(404).json({ error: 'We could not find a service request matching those details.' });
      return res.status(200).json({ request });
    }

    const orderNumber = clean(req.body?.orderNumber, 40).toUpperCase();
    if (!/^SH-[A-F0-9]{12}$/.test(orderNumber) || phone.length < 7) {
      return res.status(400).json({ error: 'Enter a valid order reference and the phone number used at checkout.' });
    }

    const [order] = await sql`
      SELECT o.order_number, o.status, o.subtotal_kes, o.payment_status, o.payment_method, o.created_at, o.updated_at,
        COALESCE(
          json_agg(json_build_object('name', i.product_name, 'quantity', i.quantity, 'size', i.variant_size, 'color', i.variant_color))
          FILTER (WHERE i.id IS NOT NULL), '[]'::json
        ) AS items,
        COALESCE((
          SELECT json_agg(json_build_object('status', h.status, 'changed_at', h.changed_at) ORDER BY h.changed_at ASC, h.id ASC)
          FROM order_status_history h WHERE h.order_id = o.id
        ), '[]'::json) AS status_history,
        COALESCE((
          SELECT json_agg(json_build_object(
            'seller_order_id', so.id,
            'seller_name', ms.display_name,
            'seller_phone', ms.phone,
            'mpesa_number', ms.mpesa_number,
            'payment_status', so.payment_status,
            'payment_confirmed_at', so.payment_confirmed_at,
            'delivery_method',so.delivery_method,'delivery_fee_kes',so.delivery_fee_kes,'delivery_area',so.delivery_area,'delivery_note',so.delivery_note,'courier_name',so.courier_name,'tracking_reference',so.tracking_reference,'dispatched_at',so.dispatched_at,'delivered_at',so.delivered_at,'collection_instructions',so.collection_instructions,
            'status', so.status,
            'created_at', so.created_at,
            'updated_at', so.updated_at,
            'items', COALESCE((
              SELECT json_agg(json_build_object('name', oi.product_name, 'quantity', oi.quantity, 'size', oi.variant_size, 'color', oi.variant_color))
              FROM order_items oi JOIN products p ON p.id=oi.product_id
              WHERE oi.order_id=o.id AND p.seller_id=so.seller_id
            ), '[]'::json),
            'status_history', COALESCE((
              SELECT json_agg(json_build_object('status', sh.status, 'changed_at', sh.changed_at) ORDER BY sh.changed_at ASC, sh.id ASC)
              FROM marketplace_seller_order_history sh WHERE sh.seller_order_id=so.id
            ), '[]'::json)
          ) ORDER BY ms.display_name)
          FROM marketplace_seller_orders so
          JOIN marketplace_sellers ms ON ms.id=so.seller_id
          WHERE so.order_id=o.id
        ), '[]'::json) AS seller_fulfilments,
        COALESCE((
          SELECT json_agg(json_build_object('status',n.status,'title',n.title,'message',n.message,'created_at',n.created_at,'seller_name',ms.display_name) ORDER BY n.created_at DESC)
          FROM marketplace_customer_order_notifications n
          JOIN marketplace_seller_orders so ON so.id=n.seller_order_id
          JOIN marketplace_sellers ms ON ms.id=so.seller_id
          WHERE n.order_id=o.id
        ), '[]'::json) AS customer_notifications
      FROM orders o
      LEFT JOIN order_items i ON i.order_id = o.id
      WHERE o.order_number = ${orderNumber}
        AND regexp_replace(o.phone, '[^0-9]', '', 'g') = ${phone}
      GROUP BY o.id
      LIMIT 1
    `;
    if (!order) return res.status(404).json({ error: 'We could not find an order matching those details. Check the reference and phone number.' });
    return res.status(200).json({ order });
  } catch (error) {
    console.error('Order or service tracking error:', error);
    return res.status(500).json({ error: 'Tracking is temporarily unavailable. Please try again.' });
  }
}
