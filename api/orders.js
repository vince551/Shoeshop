import { sql } from '../lib/db.js';

const clean = (value, max = 240) => String(value ?? '').trim().slice(0, max);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const body = req.body || {};
    const customer = body.customer || {};
    const customerName = clean(customer.name, 120);
    const phone = clean(customer.phone, 40);
    const deliveryLocation = clean(customer.location, 180);
    const items = Array.isArray(body.items) ? body.items : [];

    if (!customerName || !phone || !deliveryLocation) {
      return res.status(400).json({ error: 'Name, phone number and delivery location are required.' });
    }
    if (items.length < 1 || items.length > 20) {
      return res.status(400).json({ error: 'Your bag must contain between 1 and 20 product types.' });
    }

    const normalized = items.map(item => ({
      slug: clean(item.slug, 100),
      quantity: Number(item.quantity)
    }));

    if (normalized.some(item => !item.slug || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10)) {
      return res.status(400).json({ error: 'One or more cart items are invalid.' });
    }

    const [result] = await sql`
      SELECT place_shop_order(
        ${customerName},
        ${phone},
        ${deliveryLocation},
        ${JSON.stringify(normalized)}::jsonb
      ) AS order
    `;

    return res.status(201).json({
      message: 'Your order has been received and the available stock has been reserved. The workshop will contact you to confirm delivery and payment.',
      order: result.order
    });
  } catch (error) {
    console.error('Order submission error:', error);
    const clientErrors = ['22023', 'P0001', 'P0002'];
    if (clientErrors.includes(error.code)) {
      return res.status(error.code === 'P0002' ? 404 : 409).json({ error: error.message });
    }
    return res.status(500).json({ error: 'We could not submit your order right now. Please try again.' });
  }
}
