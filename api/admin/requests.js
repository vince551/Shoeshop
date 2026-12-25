import { sql } from '../../lib/db.js';
import { requireAdmin } from '../../lib/adminAuth.js';

const statuses = ['new','contacted','quoted','in_progress','completed'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!requireAdmin(req, res)) return;
  try {
    if (req.method === 'GET') {
      const requests = await sql`SELECT sr.id,sr.request_number,sr.request_type,sr.customer_name,sr.phone,sr.shoe_style,sr.shoe_size,sr.service_type,sr.details,sr.status,sr.created_at,sr.quote_amount_kes,sr.quote_note,sr.quote_sent_at,sr.customer_decision,sr.customer_decided_at,
          COALESCE((SELECT json_agg(json_build_object('status',h.status,'changed_at',h.changed_at) ORDER BY h.changed_at ASC,h.id ASC) FROM service_request_status_history h WHERE h.service_request_id=sr.id),'[]'::json) AS status_history
        FROM service_requests sr ORDER BY sr.created_at DESC LIMIT 300`;
      return res.status(200).json({ requests });
    }
    if (req.method === 'PATCH') {
      const id = Number(req.body?.id);
      if (!Number.isSafeInteger(id)) return res.status(400).json({ error: 'Invalid request.' });

      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'quote_amount_kes')) {
        const amount = Number(req.body.quote_amount_kes);
        const note = String(req.body.quote_note || '').trim().slice(0, 1200);
        if (!Number.isSafeInteger(amount) || amount < 0) {
          return res.status(400).json({ error: 'Enter a valid quotation amount in KSh.' });
        }
        const [request] = await sql`
          UPDATE service_requests
          SET quote_amount_kes=${amount}, quote_note=${note || null},
              quote_sent_at=NOW(), customer_decision='pending',
              customer_decided_at=NULL, status='quoted', updated_at=NOW()
          WHERE id=${id} AND status IN ('new','contacted','quoted') AND customer_decision='pending'
          RETURNING id,request_number,status,quote_amount_kes,quote_note,quote_sent_at,customer_decision
        `;
        if (!request) return res.status(409).json({ error: 'This request can no longer be quoted because it has been accepted, declined or completed.' });
        return res.status(200).json({ request, message: 'Quotation saved. Share the request reference and phone number with the customer so they can review it.' });
      }

      const status = String(req.body?.status || '');
      if (!statuses.includes(status)) return res.status(400).json({ error: 'Invalid request or status.' });
      const [request] = await sql`
        UPDATE service_requests SET status=${status},updated_at=NOW()
        WHERE id=${id} AND (
          (${status}='contacted' AND service_requests.status IN ('new','contacted') AND customer_decision='pending') OR
          (${status}='quoted' AND service_requests.status IN ('new','contacted','quoted') AND customer_decision='pending') OR
          (${status}='in_progress' AND service_requests.status IN ('accepted','in_progress') AND customer_decision='accepted') OR
          (${status}='completed' AND service_requests.status IN ('in_progress','completed') AND customer_decision='accepted')
        )
        RETURNING id,request_number,status
      `;
      if (!request) return res.status(409).json({ error: 'That workshop status change is not allowed. A customer must accept the quotation before work begins, and completed requests cannot be reopened.' });
      return res.status(200).json({ request });
    }
    res.setHeader('Allow','GET, PATCH');
    return res.status(405).json({ error:'Method not allowed.' });
  } catch (error) {
    console.error('Admin requests error:',error);
    return res.status(500).json({ error:'Unable to load or update service requests.' });
  }
}
