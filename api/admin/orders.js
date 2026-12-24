import { sql } from '../../lib/db.js';
import { requireAdmin } from '../../lib/adminAuth.js';

const statuses = ['pending','confirmed','processing','ready','completed','cancelled'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!requireAdmin(req, res)) return;
  try {
    if (req.method === 'GET') {
      const orders = await sql`
        SELECT o.id,o.order_number,o.customer_name,o.phone,o.delivery_location,o.subtotal_kes,o.status,o.payment_status,o.created_at,
          COALESCE(json_agg(json_build_object('name',i.product_name,'quantity',i.quantity,'unitPrice',i.unit_price_kes,'lineTotal',i.line_total_kes)) FILTER (WHERE i.id IS NOT NULL),'[]'::json) AS items
        FROM orders o LEFT JOIN order_items i ON i.order_id=o.id
        GROUP BY o.id ORDER BY o.created_at DESC LIMIT 200
      `;
      return res.status(200).json({ orders });
    }
    if (req.method === 'PATCH') {
      const id = Number(req.body?.id);
      const status = String(req.body?.status || '');
      if (!Number.isSafeInteger(id) || !statuses.includes(status)) return res.status(400).json({ error: 'Invalid order or status.' });
      const [order] = await sql`UPDATE orders SET status=${status},updated_at=NOW() WHERE id=${id} RETURNING id,order_number,status`;
      if (!order) return res.status(404).json({ error: 'Order not found.' });
      return res.status(200).json({ order });
    }
    res.setHeader('Allow','GET, PATCH');
    return res.status(405).json({ error:'Method not allowed.' });
  } catch (error) {
    console.error('Admin orders error:',error);
    return res.status(500).json({ error:'Unable to load or update orders.' });
  }
}
