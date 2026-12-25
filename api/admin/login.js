import { createHash, timingSafeEqual } from 'node:crypto';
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
  if (!emailMatches) {
    clearAdminCookie(res);
    return res.status(401).json({ error: 'Incorrect administrator email or password.' });
  }
  const identifierHash = createHash('sha256').update(configuredEmail).digest('hex');
  const [lock] = await (await import('../../lib/db.js')).sql`SELECT locked_until FROM admin_login_attempts WHERE identifier_hash=${identifierHash} LIMIT 1`;
  if (lock?.locked_until && new Date(lock.locked_until).getTime() > Date.now()) {
    clearAdminCookie(res);
    return res.status(429).json({ error: 'Too many unsuccessful owner sign-in attempts. Try again in 15 minutes.' });
  }
  const passwordMatches = passwordA.length === passwordB.length && timingSafeEqual(passwordA, passwordB);
  if (!passwordMatches) {
    const [attempt] = await (await import('../../lib/db.js')).sql`
      INSERT INTO admin_login_attempts (identifier_hash,attempts,updated_at)
      VALUES (${identifierHash},1,NOW())
      ON CONFLICT (identifier_hash) DO UPDATE SET
        attempts=CASE WHEN admin_login_attempts.locked_until IS NOT NULL AND admin_login_attempts.locked_until<=NOW() THEN 1 ELSE admin_login_attempts.attempts+1 END,
        locked_until=CASE WHEN (CASE WHEN admin_login_attempts.locked_until IS NOT NULL AND admin_login_attempts.locked_until<=NOW() THEN 1 ELSE admin_login_attempts.attempts+1 END)>=5 THEN NOW()+INTERVAL '15 minutes' ELSE NULL END,
        updated_at=NOW()
      RETURNING attempts,locked_until
    `;
    clearAdminCookie(res);
    if (attempt?.attempts >= 5) return res.status(429).json({ error: 'Too many unsuccessful owner sign-in attempts. Try again in 15 minutes.' });
    return res.status(401).json({ error: 'Incorrect administrator email or password.' });
  }
  const { sql } = await import('../../lib/db.js');
  await sql`DELETE FROM admin_login_attempts WHERE identifier_hash=${identifierHash}`;
  setAdminCookie(res);
  return res.status(200).json({ authenticated: true });
}
