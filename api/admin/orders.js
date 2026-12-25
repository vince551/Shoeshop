import { sql } from '../../lib/db.js';
import { requireAdmin } from '../../lib/adminAuth.js';

const statuses = ['pending','confirmed','processing','ready','completed','cancelled'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!requireAdmin(req, res)) return;
  try {
    if (req.method === 'GET') {
      const orders = await sql`
        SELECT o.id,o.order_number,o.customer_name,o.phone,o.delivery_location,o.subtotal_kes,o.status,o.payment_status,o.payment_method,o.payment_reference,o.payment_recorded_at,o.payment_note,o.created_at,
          COALESCE(json_agg(json_build_object('name',i.product_name,'quantity',i.quantity,'unitPrice',i.unit_price_kes,'lineTotal',i.line_total_kes)) FILTER (WHERE i.id IS NOT NULL),'[]'::json) AS items
        FROM orders o LEFT JOIN order_items i ON i.order_id=o.id
        GROUP BY o.id ORDER BY o.created_at DESC LIMIT 200
      `;
      return res.status(200).json({ orders });
    }
    if (req.method === 'PATCH') {
      const id = Number(req.body?.id);
      const status = req.body?.status == null ? null : String(req.body.status);
      const paymentStatus = req.body?.payment_status == null ? null : String(req.body.payment_status);
      const paymentMethod = req.body?.payment_method == null ? null : String(req.body.payment_method);
      const paymentReference = req.body?.payment_reference == null ? null : String(req.body.payment_reference).trim().slice(0,120);
      const paymentNote = req.body?.payment_note == null ? null : String(req.body.payment_note).trim().slice(0,500);
      const paymentMethods = ['manual_later','cash','bank_transfer','mpesa_manual'];
      const paymentStatuses = ['not_started','pending','paid','failed','cancelled','refunded'];
      if (!Number.isSafeInteger(id) || id < 1 || (status == null && paymentStatus == null) ||
          (status != null && !statuses.includes(status)) ||
          (paymentStatus != null && !paymentStatuses.includes(paymentStatus)) ||
          (paymentMethod != null && !paymentMethods.includes(paymentMethod))) {
        return res.status(400).json({ error: 'Invalid order, order status or payment status.' });
      }

      let order;
      if (status === 'completed') {
        const [current] = await sql`SELECT status,payment_status FROM orders WHERE id=${id}`;
        if (!current) return res.status(404).json({ error: 'Order not found.' });
        if (current.status !== 'ready' || current.payment_status !== 'paid') {
          return res.status(409).json({ error: 'An order can only be completed after it is marked ready and payment is recorded as paid.' });
        }
      }
      if (status !== null) {
        const [result] = await sql`SELECT set_shop_order_status(${id}, ${status}) AS order`;
        order = result.order;
        if (!order) return res.status(404).json({ error: 'Order not found.' });
      }

      if (paymentStatus !== null) {
        if (paymentStatus === 'paid' && (!paymentMethod || paymentMethod === 'manual_later')) {
          return res.status(400).json({ error: 'Select how the customer paid before recording payment.' });
        }
        if (paymentStatus === 'refunded') {
          const [updated] = await sql`
            UPDATE orders SET payment_status='refunded', updated_at=NOW()
            WHERE id=${id} AND payment_status='paid'
            RETURNING id,order_number,status,payment_status,payment_method,payment_reference,payment_recorded_at,payment_note
          `;
          if (!updated) return res.status(409).json({ error: 'Only a paid order can be marked as refunded.' });
          order = updated;
        } else {
          const [updated] = await sql`
            UPDATE orders SET payment_status=${paymentStatus},
              payment_method=COALESCE(${paymentMethod},payment_method),
              payment_reference=CASE WHEN ${paymentStatus}='paid' THEN NULLIF(${paymentReference},'') ELSE payment_reference END,
              payment_recorded_at=CASE WHEN ${paymentStatus}='paid' THEN NOW() ELSE payment_recorded_at END,
              payment_note=CASE WHEN ${paymentStatus}='paid' THEN NULLIF(${paymentNote},'') ELSE payment_note END,
              updated_at=NOW()
            WHERE id=${id} AND status <> 'cancelled' AND payment_status <> 'refunded'
            RETURNING id,order_number,status,payment_status,payment_method,payment_reference,payment_recorded_at,payment_note
          `;
          if (!updated) return res.status(409).json({ error: 'Payment cannot be changed for a cancelled or refunded order.' });
          order = updated;
        }
        if (!updated) return res.status(404).json({ error: 'Order not found.' });
        order = updated;
      }

      return res.status(200).json({ order });
    }
    res.setHeader('Allow','GET, PATCH');
    return res.status(405).json({ error:'Method not allowed.' });
  } catch (error) {
    console.error('Admin orders error:',error);
    if (error.code === '22023') return res.status(409).json({ error: error.message });
    return res.status(500).json({ error:'Unable to load or update orders.' });
  }
}
