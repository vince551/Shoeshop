import { sql } from '../lib/db.js';

const clean = (value, max = 1200) => String(value ?? '').trim().slice(0, max);
const makeRequestNumber = () => `SR-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const body = req.body || {};
    const requestType = body.type === 'repair' ? 'repair' : body.type === 'custom_shoe' ? 'custom_shoe' : null;
    const customerName = clean(body.customerName, 120);
    const phone = clean(body.phone, 40);
    const shoeStyle = clean(body.shoeStyle, 160);
    const shoeSize = clean(body.shoeSize, 100);
    const serviceType = clean(body.serviceType, 120);
    const details = clean(body.details, 4000);

    if (!requestType || !customerName || !phone) {
      return res.status(400).json({ error: 'Request type, customer name and phone number are required.' });
    }
    if (requestType === 'repair' && !serviceType) {
      return res.status(400).json({ error: 'Please select the repair service you need.' });
    }

    const requestNumber = makeRequestNumber();
    await sql`
      INSERT INTO service_requests
        (request_number, request_type, customer_name, phone, shoe_style, shoe_size, service_type, details)
      VALUES
        (${requestNumber}, ${requestType}, ${customerName}, ${phone},
         ${shoeStyle || null}, ${shoeSize || null}, ${serviceType || null}, ${details || null})
    `;

    return res.status(201).json({
      message: requestType === 'repair'
        ? 'Your repair request has been received. The workshop will contact you shortly.'
        : 'Your custom shoe enquiry has been received. The workshop will contact you to discuss your design.',
      requestNumber
    });
  } catch (error) {
    console.error('Service request submission error:', error);
    return res.status(500).json({ error: 'We could not submit your request right now. Please try again.' });
  }
}
