import { timingSafeEqual } from 'node:crypto';
import { setAdminCookie, clearAdminCookie } from '../../lib/adminAuth.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const configuredEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const configuredPassword = process.env.ADMIN_PASSWORD || '';
  const secret = process.env.ADMIN_SESSION_SECRET || '';
  const suppliedEmail = String(req.body?.email || '').trim().toLowerCase();
  const suppliedPassword = String(req.body?.password || '');
  if (!configuredEmail || !configuredPassword || secret.length < 32) {
    return res.status(503).json({ error: 'Administrator access is not configured yet. Set ADMIN_EMAIL, ADMIN_PASSWORD and ADMIN_SESSION_SECRET in Vercel.' });
  }
  const emailA = Buffer.from(suppliedEmail);
  const emailB = Buffer.from(configuredEmail);
  const passwordA = Buffer.from(suppliedPassword);
  const passwordB = Buffer.from(configuredPassword);
  const emailMatches = emailA.length === emailB.length && timingSafeEqual(emailA, emailB);
  const passwordMatches = passwordA.length === passwordB.length && timingSafeEqual(passwordA, passwordB);
  if (!emailMatches || !passwordMatches) {
    clearAdminCookie(res);
    return res.status(401).json({ error: 'Incorrect administrator email or password.' });
  }
  setAdminCookie(res);
  return res.status(200).json({ authenticated: true });
}
