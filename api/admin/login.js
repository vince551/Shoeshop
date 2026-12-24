import { timingSafeEqual } from 'node:crypto';
import { setAdminCookie, clearAdminCookie } from '../../lib/adminAuth.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const configured = process.env.ADMIN_PASSWORD || '';
  const secret = process.env.ADMIN_SESSION_SECRET || '';
  const supplied = String(req.body?.password || '');
  if (!configured || secret.length < 32) {
    return res.status(503).json({ error: 'Administrator access is not configured yet. Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET in Vercel.' });
  }
  const a = Buffer.from(supplied);
  const b = Buffer.from(configured);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    clearAdminCookie(res);
    return res.status(401).json({ error: 'Incorrect administrator password.' });
  }
  setAdminCookie(res);
  return res.status(200).json({ authenticated: true });
}
