import { sql } from '../db.js';
import { requireAdmin } from '../adminAuth.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  if (!requireAdmin(req, res)) return;

  try {
    const [summaryRows, monthly, topProducts, recentProductSales, recentVariantSales, orderStatuses, requestSummary, customerRows] = await Promise.all([
      sql`
        SELECT
          COUNT(*)::int AS total_orders,
          COUNT(*) FILTER (WHERE status IN ('pending','confirmed','processing','ready'))::int AS open_orders,
          COUNT(*) FILTER (WHERE status='completed')::int AS completed_orders,
          COUNT(*) FILTER (WHERE payment_status='paid')::int AS paid_orders,
          COUNT(*) FILTER (WHERE payment_status<>'paid' OR payment_status IS NULL)::int AS unpaid_orders,
          COALESCE(SUM(subtotal_kes) FILTER (WHERE payment_status='paid'),0)::numeric AS paid_revenue
        FROM orders
      `,
      sql`
        SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
          COUNT(*)::int AS orders,
          COALESCE(SUM(subtotal_kes) FILTER (WHERE payment_status='paid'),0)::numeric AS paid_revenue
        FROM orders
        WHERE created_at >= date_trunc('month', NOW()) - INTERVAL '11 months'
        GROUP BY date_trunc('month', created_at)
        ORDER BY date_trunc('month', created_at)
      `,
      sql`
        SELECT i.product_name AS name, SUM(i.quantity)::int AS units,
          COALESCE(SUM(i.line_total_kes),0)::numeric AS order_value
        FROM order_items i
        JOIN orders o ON o.id=i.order_id
        WHERE o.status <> 'cancelled'
        GROUP BY i.product_name
        ORDER BY SUM(i.quantity) DESC, SUM(i.line_total_kes) DESC
        LIMIT 5
      `,
      sql`
        SELECT i.product_name AS name, SUM(i.quantity)::int AS units,
          COALESCE(SUM(i.line_total_kes),0)::numeric AS order_value
        FROM order_items i
        JOIN orders o ON o.id=i.order_id
        WHERE o.status <> 'cancelled'
          AND o.payment_status='paid'
          AND o.created_at >= NOW() - INTERVAL '7 days'
        GROUP BY i.product_name
        ORDER BY SUM(i.quantity) DESC, SUM(i.line_total_kes) DESC
        LIMIT 5
      `,
      sql`
        SELECT i.product_name AS name, i.variant_size AS size, i.variant_color AS color,
          SUM(i.quantity)::int AS units
        FROM order_items i
        JOIN orders o ON o.id=i.order_id
        WHERE o.status <> 'cancelled'
          AND o.payment_status='paid'
          AND o.created_at >= NOW() - INTERVAL '7 days'
          AND i.variant_id IS NOT NULL
        GROUP BY i.product_name, i.variant_size, i.variant_color
        ORDER BY SUM(i.quantity) DESC
      `,
      sql`
        SELECT status, COUNT(*)::int AS count
        FROM orders
        GROUP BY status
        ORDER BY count DESC
      `,
      sql`
        SELECT COUNT(*)::int AS total_requests,
          COUNT(*) FILTER (WHERE request_type='custom_shoe')::int AS custom_shoe_requests,
          COUNT(*) FILTER (WHERE request_type='repair')::int AS repair_requests,
          COUNT(*) FILTER (WHERE status NOT IN ('completed','declined'))::int AS active_requests
        FROM service_requests
      `,
      sql`
        SELECT COUNT(DISTINCT phone)::int AS customer_contacts
        FROM (
          SELECT phone FROM orders WHERE phone IS NOT NULL AND phone <> ''
          UNION
          SELECT phone FROM service_requests WHERE phone IS NOT NULL AND phone <> ''
        ) contacts
      `
    ]);

    const summary = summaryRows[0] || {};
    return res.status(200).json({
      summary: {
        totalOrders: Number(summary.total_orders || 0),
        openOrders: Number(summary.open_orders || 0),
        completedOrders: Number(summary.completed_orders || 0),
        paidOrders: Number(summary.paid_orders || 0),
        unpaidOrders: Number(summary.unpaid_orders || 0),
        paidRevenue: Number(summary.paid_revenue || 0),
        customerContacts: Number(customerRows[0]?.customer_contacts || 0),
        totalRequests: Number(requestSummary[0]?.total_requests || 0),
        customShoeRequests: Number(requestSummary[0]?.custom_shoe_requests || 0),
        repairRequests: Number(requestSummary[0]?.repair_requests || 0),
        activeRequests: Number(requestSummary[0]?.active_requests || 0)
      },
      monthly: monthly.map(row => ({
        month: row.month,
        orders: Number(row.orders || 0),
        paidRevenue: Number(row.paid_revenue || 0)
      })),
      topProducts: topProducts.map(row => ({
        name: row.name,
        units: Number(row.units || 0),
        orderValue: Number(row.order_value || 0)
      })),
      recentProductSales: recentProductSales.map(row => ({
        name: row.name,
        units: Number(row.units || 0),
        orderValue: Number(row.order_value || 0)
      })),
      recentVariantSales: recentVariantSales.map(row => ({ name: row.name, size: row.size, color: row.color, units: Number(row.units || 0) })),
      orderStatuses: orderStatuses.map(row => ({
        status: row.status,
        count: Number(row.count || 0)
      }))
    });
  } catch (error) {
    console.error('Admin analytics error:', error);
    return res.status(500).json({ error: 'Unable to load business analytics.' });
  }
}
