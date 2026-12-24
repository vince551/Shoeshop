import { sql } from '../../lib/db.js';
import { requireAdmin } from '../../lib/adminAuth.js';

const statuses = ['new','contacted','quoted','accepted','in_progress','completed','declined'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!requireAdmin(req, res)) return;
  try {
    if (req.method === 'GET') {
      const requests = await sql`SELECT id,request_number,request_type,customer_name,phone,shoe_style,shoe_size,service_type,details,status,created_at FROM service_requests ORDER BY created_at DESC LIMIT 300`;
      return res.status(200).json({ requests });
    }
    if (req.method === 'PATCH') {
      const id = Number(req.body?.id);
      const status = String(req.body?.status || '');
      if (!Number.isSafeInteger(id) || !statuses.includes(status)) return res.status(400).json({ error: 'Invalid request or status.' });
      const [request] = await sql`UPDATE service_requests SET status=${status},updated_at=NOW() WHERE id=${id} RETURNING id,request_number,status`;
      if (!request) return res.status(404).json({ error: 'Request not found.' });
      return res.status(200).json({ request });
    }
    res.setHeader('Allow','GET, PATCH');
    return res.status(405).json({ error:'Method not allowed.' });
  } catch (error) {
    console.error('Admin requests error:',error);
    return res.status(500).json({ error:'Unable to load or update service requests.' });
  }
}
