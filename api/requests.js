import { createHash } from 'node:crypto';
import { sql } from '../lib/db.js';
import { getCustomerUserId } from '../lib/customerAuth.js';
import { limitPublicRequest } from '../lib/publicRateLimit.js';

const clean = (value, max = 1200) => String(value ?? '').trim().slice(0, max);
const digits = value => String(value ?? '').replace(/[^0-9]/g, '').slice(0, 15);
const makeRequestNumber = () => `SR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  if (!await limitPublicRequest(req, res, { scope: 'service-request', maxAttempts: 10 })) return;

  try {
    const body = req.body || {};
    const idempotencyKey = String(req.headers['idempotency-key'] || '').trim();
    if (!UUID_PATTERN.test(idempotencyKey)) {
      return res.status(400).json({ error: 'A valid request key is required. Please refresh the page and try again.' });
    }
    const requestType = body.type === 'repair' ? 'repair' : body.type === 'custom_shoe' ? 'custom_shoe' : null;
    const customerName = clean(body.customerName, 120);
    const phone = clean(body.phone, 40);
    const shoeStyle = clean(body.shoeStyle, 160);
    const shoeSize = clean(body.shoeSize, 100);
    const serviceType = clean(body.serviceType, 120);
    const details = clean(body.details, 4000);

    if (!requestType || customerName.length < 2 || digits(phone).length < 7) {
      return res.status(400).json({ error: 'Choose a request type, enter your full name and provide a valid phone number.' });
    }
    if (requestType === 'repair' && (!serviceType || !details)) {
      return res.status(400).json({ error: 'Select the repair service and describe the shoe and the work required.' });
    }
    if (requestType === 'custom_shoe' && (!shoeStyle || !shoeSize || !details)) {
      return res.status(400).json({ error: 'Provide the shoe style, size or measurements, and design details.' });
    }

    const customerUserId = await getCustomerUserId(req);
    const legacyFingerprint = createHash('sha256').update(JSON.stringify(body)).digest('hex');
    const fingerprint = createHash('sha256').update(JSON.stringify({ body, customerUserId })).digest('hex');
    const requestNumber = makeRequestNumber();
    const [created] = await sql`
      INSERT INTO service_requests
        (request_number, request_type, customer_name, phone, shoe_style, shoe_size, service_type, details, customer_user_id, idempotency_key, idempotency_fingerprint)
      VALUES
        (${requestNumber}, ${requestType}, ${customerName}, ${phone},
         ${shoeStyle || null}, ${shoeSize || null}, ${serviceType || null}, ${details || null},
         ${customerUserId}::uuid, ${idempotencyKey}::uuid, ${fingerprint}
        )
      ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
      RETURNING request_number
    `;

    let finalRequestNumber = created?.request_number;
    if (!finalRequestNumber) {
      const [existing] = await sql`SELECT request_number,idempotency_fingerprint,customer_user_id FROM service_requests WHERE idempotency_key=${idempotencyKey}::uuid LIMIT 1`;
      if (!existing) throw new Error('Idempotent request could not be recovered.');
      const sameLegacyAttempt = existing.customer_user_id === customerUserId && existing.idempotency_fingerprint === legacyFingerprint;
      if (existing.idempotency_fingerprint !== fingerprint && !sameLegacyAttempt) {
        return res.status(409).json({ error: 'This request key was already used for different details. Please submit again.' });
      }
      finalRequestNumber = existing.request_number;
    }

    return res.status(created ? 201 : 200).json({
      message: requestType === 'repair'
        ? 'Your repair request has been received. The workshop will contact you shortly.'
        : 'Your custom shoe enquiry has been received. The workshop will contact you to discuss your design.',
      requestNumber: finalRequestNumber
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    console.error('Service request submission error:', error);
    return res.status(500).json({ error: 'We could not submit your request right now. Please try again.' });
  }
}
