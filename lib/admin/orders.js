import { sql } from '../db.js';
import { requireAdmin } from '../adminAuth.js';

const statuses = ['pending','confirmed','processing','ready','completed','cancelled'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!requireAdmin(req, res)) return;
  try {
    if (req.method === 'GET') {
      const orders = await sql`
        SELECT o.id,o.order_number,o.customer_name,o.phone,o.delivery_location,o.subtotal_kes,
          COALESCE((SELECT SUM(oi2.line_total_kes) FROM order_items oi2 JOIN products p2 ON p2.id=oi2.product_id WHERE oi2.order_id=o.id AND p2.seller_id IS NULL),0)::int AS owner_product_total_kes,
          COALESCE((SELECT SUM(oi2.line_total_kes) FROM order_items oi2 JOIN products p2 ON p2.id=oi2.product_id WHERE oi2.order_id=o.id AND p2.seller_id IS NOT NULL),0)::int AS seller_product_total_kes,
          COALESCE((SELECT SUM(so2.delivery_fee_kes) FROM marketplace_seller_orders so2 WHERE so2.order_id=o.id),0)::int AS seller_delivery_total_kes,
          COALESCE((SELECT SUM(so2.delivery_fee_kes+COALESCE((SELECT SUM(oi2.line_total_kes) FROM order_items oi2 JOIN products p2 ON p2.id=oi2.product_id WHERE oi2.order_id=so2.order_id AND p2.seller_id=so2.seller_id),0)) FROM marketplace_seller_orders so2 WHERE so2.order_id=o.id AND so2.payment_status='paid'),0)::int AS seller_paid_total_kes,
          o.status,o.payment_status,o.payment_method,o.payment_reference,o.payment_recorded_at,o.payment_note,o.created_at,
          COALESCE(json_agg(json_build_object('name',i.product_name,'quantity',i.quantity,'size',i.variant_size,'color',i.variant_color,'unitPrice',i.unit_price_kes,'lineTotal',i.line_total_kes,'sellerName',COALESCE(ms.display_name,'ShoeShop Store'),'marketplaceListing',(p.seller_id IS NOT NULL),'sellerPaymentStatus',so.payment_status,'sellerStatus',so.status,'deliveryFeeKes',so.delivery_fee_kes)) FILTER (WHERE i.id IS NOT NULL),'[]'::json) AS items,
          COALESCE((SELECT json_agg(json_build_object('status',h.status,'changed_at',h.changed_at) ORDER BY h.changed_at ASC,h.id ASC) FROM order_status_history h WHERE h.order_id=o.id),'[]'::json) AS status_history
        FROM orders o LEFT JOIN order_items i ON i.order_id=o.id LEFT JOIN products p ON p.id=i.product_id LEFT JOIN marketplace_sellers ms ON ms.id=p.seller_id LEFT JOIN marketplace_seller_orders so ON so.order_id=o.id AND so.seller_id=p.seller_id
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
      if (!Number.isSafeInteger(id) || id < 1 || (status == null && paymentStatus == null) || (status != null && paymentStatus != null) ||
          (status != null && !statuses.includes(status)) ||
          (paymentStatus != null && !paymentStatuses.includes(paymentStatus)) ||
          (paymentMethod != null && !paymentMethods.includes(paymentMethod))) {
        return res.status(400).json({ error: 'Invalid order, order status or payment status.' });
      }

      let order;
      if (status !== null) {
        const [result] = await sql`SELECT set_shop_order_status(${id}, ${status}) AS order`;
        order = result.order;
        if (!order) return res.status(404).json({ error: 'Order not found.' });
      } else {
        const [result] = await sql`
          SELECT set_shop_order_payment(
            ${id}, ${paymentStatus}, ${paymentMethod},
            ${paymentReference}, ${paymentNote}
          ) AS order
        `;
        order = result.order;
        if (!order) return res.status(404).json({ error: 'Order not found.' });
      }

      return res.status(200).json({ order });
    }
    res.setHeader('Allow','GET, PATCH');
    return res.status(405).json({ error:'Method not allowed.' });
  } catch (error) {
    console.error('Admin orders error:',error);
    if (error.code === '22023' || error.code === '23505') return res.status(409).json({ error: error.code==='23505'?'This M-Pesa transaction reference has already been used for another payment.':error.message });
    return res.status(500).json({ error:'Unable to load or update orders.' });
  }
}
