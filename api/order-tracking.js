import { sql } from '../lib/db.js';

const clean = (value, max = 120) => String(value ?? '').trim().slice(0, max);
const digits = value => String(value ?? '').replace(/[^0-9]/g, '').slice(0, 15);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const orderNumber = clean(req.body?.orderNumber, 40).toUpperCase();
    const phone = digits(req.body?.phone);

    if (!/^SH-[A-F0-9]{12}$/.test(orderNumber) || phone.length < 7) {
      return res.status(400).json({ error: 'Enter a valid order reference and the phone number used at checkout.' });
    }

    const [order] = await sql`
      SELECT o.order_number, o.status, o.subtotal_kes, o.created_at, o.updated_at,
        COALESCE(
          json_agg(json_build_object(
            'name', i.product_name,
            'quantity', i.quantity
          )) FILTER (WHERE i.id IS NOT NULL),
          '[]'::json
        ) AS items
      FROM orders o
      LEFT JOIN order_items i ON i.order_id = o.id
      WHERE o.order_number = ${orderNumber}
        AND regexp_replace(o.phone, '[^0-9]', '', 'g') = ${phone}
      GROUP BY o.id
      LIMIT 1
    `;

    if (!order) {
      return res.status(404).json({ error: 'We could not find an order matching those details. Check the reference and phone number.' });
    }

    return res.status(200).json({ order });
  } catch (error) {
    console.error('Order tracking error:', error);
    return res.status(500).json({ error: 'Order tracking is temporarily unavailable. Please try again.' });
  }
}
