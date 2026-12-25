import { createRemoteJWKSet, jwtVerify } from 'jose';

const authBaseUrl = process.env.VITE_NEON_AUTH_URL || '';
const authOrigin = authBaseUrl ? new URL(authBaseUrl).origin : '';
const jwks = authBaseUrl
  ? createRemoteJWKSet(new URL(`${authBaseUrl.replace(/\/$/, '')}/.well-known/jwks.json`))
  : null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getCustomerUserId(req) {
  const authorization = String(req.headers.authorization || '');
  if (!authorization) return null;
  if (!authorization.toLowerCase().startsWith('bearer ')) {
    const error = new Error('Invalid customer authentication.');
    error.statusCode = 401;
    throw error;
  }
  if (!jwks || !authOrigin) {
    const error = new Error('Customer authentication is not configured.');
    error.statusCode = 503;
    throw error;
  }
  try {
    const token = authorization.slice(7).trim();
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ['EdDSA'],
      issuer: authOrigin,
      audience: authOrigin
    });
    const userId = String(payload.sub || '');
    if (!UUID.test(userId)) throw new Error('Invalid user identity.');
    return userId;
  } catch {
    const error = new Error('Your sign-in has expired. Please sign in again.');
    error.statusCode = 401;
    throw error;
  }
}
