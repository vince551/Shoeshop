import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'shoeshop_admin';
const MAX_AGE = 60 * 60 * 8;

function signature(value) {
  return createHmac('sha256', process.env.ADMIN_SESSION_SECRET).update(value).digest('base64url');
}

export function setAdminCookie(res) {
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp: Date.now() + MAX_AGE * 1000 })).toString('base64url');
  const token = payload + '.' + signature(payload);
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/api/admin; Max-Age=${MAX_AGE}`);
}

export function clearAdminCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/api/admin; Max-Age=0`);
}

export function isAdmin(req) {
  if (!process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET.length < 32) return false;
  const cookieHeader = req.headers.cookie || '';
  const token = cookieHeader.split(';').map(x => x.trim()).find(x => x.startsWith(COOKIE_NAME + '='))?.slice(COOKIE_NAME.length + 1);
  if (!token) return false;
  const [payload, supplied] = token.split('.');
  if (!payload || !supplied) return false;
  const expected = signature(payload);
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.role === 'admin' && Number(data.exp) > Date.now();
  } catch {
    return false;
  }
}

export function requireAdmin(req, res) {
  if (!isAdmin(req)) {
    res.status(401).json({ error: 'Administrator sign-in required.' });
    return false;
  }
  return true;
}
