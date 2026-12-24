import { sql } from '../lib/db.js';

const clean = (value, max = 240) => String(value ?? '').trim().slice(0, max);
const makeOrderNumber = () => `SH-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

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

    const quantities = new Map();
    for (const item of items) {
      const slug = clean(item.slug, 100);
      const quantity = Number(item.quantity);
      if (!slug || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        return res.status(400).json({ error: 'One or more cart items are invalid.' });
      }
      quantities.set(slug, (quantities.get(slug) || 0) + quantity);
    }

    const slugs = [...quantities.keys()];
    const products = [];
    for (const slug of slugs) {
      const matches = await sql`
        SELECT id, slug, name, price_kes, stock_quantity
        FROM products
        WHERE slug = ${slug} AND active = TRUE
        LIMIT 1
      `;
      if (matches[0]) products.push(matches[0]);
    }

    if (products.length !== slugs.length) {
      return res.status(400).json({ error: 'A product in your bag is no longer available. Refresh the catalogue and try again.' });
    }

    const unavailable = products.find(product => product.stock_quantity !== null && quantities.get(product.slug) > Number(product.stock_quantity));
    if (unavailable) return res.status(409).json({ error: unavailable.stock_quantity === 0 ? unavailable.name + ' is currently out of stock.' : 'Only ' + unavailable.stock_quantity + ' unit(s) of ' + unavailable.name + ' are currently available.' });

    const orderItems = products.map(product => {
      const quantity = quantities.get(product.slug);
      const unitPrice = Number(product.price_kes);
      return {
        productId: product.id,
        productName: product.name,
        unitPrice,
        quantity,
        lineTotal: unitPrice * quantity
      };
    });
    const subtotal = orderItems.reduce((sum, item) => sum + item.lineTotal, 0);
    const orderNumber = makeOrderNumber();

    const [order] = await sql`
      INSERT INTO orders (order_number, customer_name, phone, delivery_location, subtotal_kes)
      VALUES (${orderNumber}, ${customerName}, ${phone}, ${deliveryLocation}, ${subtotal})
      RETURNING id, order_number, subtotal_kes, status, payment_status, created_at
    `;

    for (const item of orderItems) {
      await sql`
        INSERT INTO order_items (order_id, product_id, product_name, unit_price_kes, quantity, line_total_kes)
        VALUES (${order.id}, ${item.productId}, ${item.productName}, ${item.unitPrice}, ${item.quantity}, ${item.lineTotal})
      `;
    }

    return res.status(201).json({
      message: 'Your order enquiry has been received. The workshop will contact you to confirm delivery and payment.',
      order: {
        orderNumber: order.order_number,
        subtotalKes: Number(order.subtotal_kes),
        status: order.status,
        paymentStatus: order.payment_status
      }
    });
  } catch (error) {
    console.error('Order submission error:', error);
    return res.status(500).json({ error: 'We could not submit your order right now. Please try again.' });
  }
}
