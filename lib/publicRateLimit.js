import { createHmac } from 'node:crypto';
import { sql } from './db.js';

const WINDOW_MINUTES = 15;

export async function limitPublicRequest(req, res, { scope, maxAttempts }) {
  const secret = process.env.ADMIN_SESSION_SECRET || '';
  if (secret.length < 32) {
    res.status(503).json({ error: 'This service is temporarily unavailable. Please try again later.' });
    return false;
  }

  const rawIp = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (!rawIp || rawIp.length > 100) {
    res.status(503).json({ error: 'This service is temporarily unavailable. Please try again later.' });
    return false;
  }

  const identifierHash = createHmac('sha256', secret).update(scope + ':' + rawIp).digest('hex');
  try {
    const [row] = await sql`
      INSERT INTO public.public_request_limits (identifier_hash, attempts, window_started_at, updated_at)
      VALUES (${identifierHash}, 1, NOW(), NOW())
      ON CONFLICT (identifier_hash) DO UPDATE SET
        attempts = CASE
          WHEN public_request_limits.window_started_at <= NOW() - INTERVAL '15 minutes' THEN 1
          ELSE public_request_limits.attempts + 1
        END,
        window_started_at = CASE
          WHEN public_request_limits.window_started_at <= NOW() - INTERVAL '15 minutes' THEN NOW()
          ELSE public_request_limits.window_started_at
        END,
        updated_at = NOW()
      RETURNING attempts
    `;
    if (row.attempts > maxAttempts) {
      res.setHeader('Retry-After', String(WINDOW_MINUTES * 60));
      res.status(429).json({ error: 'Too many attempts. Please wait 15 minutes and try again.' });
      return false;
    }
    if (row.attempts === 1) {
      await sql`DELETE FROM public.public_request_limits WHERE window_started_at < NOW() - INTERVAL '1 day'`;
    }
    return true;
  } catch (error) {
    console.error('Public request rate limit error:', error);
    res.status(503).json({ error: 'This service is temporarily unavailable. Please try again later.' });
    return false;
  }
}
