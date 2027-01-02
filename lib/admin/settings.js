import { sql } from '../db.js';
import { requireAdmin } from '../adminAuth.js';

const clean = (value, max = 240) => String(value ?? '').trim().slice(0, max);
const safeUrl = value => {
  const url = clean(value, 500);
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!requireAdmin(req, res)) return;
  try {
    if (req.method === 'GET') {
      const [settings] = await sql`SELECT * FROM shop_settings WHERE id=1 LIMIT 1`;
      return res.status(200).json({ settings });
    }
    if (req.method === 'PATCH') {
      const b = req.body || {};
      const businessName = clean(b.business_name, 120);
      const hasReceiptDesign = Object.prototype.hasOwnProperty.call(b, 'receipt_design');
      const rawReceiptDesign = hasReceiptDesign && b.receipt_design && typeof b.receipt_design === 'object' && !Array.isArray(b.receipt_design) ? b.receipt_design : null;
      if (hasReceiptDesign && !rawReceiptDesign) return res.status(400).json({ error: 'Invalid receipt design.' });
      const receiptLogo = rawReceiptDesign ? safeUrl(rawReceiptDesign.logo_url) : '';
      const receiptAccent = String(rawReceiptDesign?.accent || '#173b2b').trim();
      const receiptLayout = String(rawReceiptDesign?.layout || '80mm').trim().toLowerCase();
      if (rawReceiptDesign && (!['80mm', 'a4'].includes(receiptLayout) ||
          !/^#[0-9a-fA-F]{6}$/.test(receiptAccent) ||
          receiptLogo === null ||
          (rawReceiptDesign.logo_url && !receiptLogo))) {
        return res.status(400).json({ error: 'Receipt layout, accent colour or logo URL is invalid. Logos must use HTTPS.' });
      }
      const receiptDesign = rawReceiptDesign ? {
        layout: receiptLayout,
        accent: receiptAccent,
        heading: clean(rawReceiptDesign.heading || 'SALES RECEIPT', 60),
        footer: clean(rawReceiptDesign.footer, 240),
        return_policy: clean(rawReceiptDesign.return_policy, 500),
        logo_url: receiptLogo || '',
        show_customer: rawReceiptDesign.show_customer !== false,
        show_phone: rawReceiptDesign.show_phone !== false,
        show_delivery: rawReceiptDesign.show_delivery !== false,
        show_payment: rawReceiptDesign.show_payment !== false,
        show_reference: rawReceiptDesign.show_reference !== false,
      } : null;
      const email = clean(b.email, 160);
      const instagram = safeUrl(b.instagram_url);
      const facebook = safeUrl(b.facebook_url);
      if ((!hasReceiptDesign && !businessName) || (hasReceiptDesign && !receiptDesign) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || instagram === null || facebook === null) {
        return res.status(400).json({ error: 'Check the business name, email and social links. Social links must use HTTPS.' });
      }
      const [settings] = await sql`
        UPDATE shop_settings SET
          business_name=CASE WHEN ${hasReceiptDesign} THEN business_name ELSE ${businessName} END,
          receipt_design=CASE WHEN ${hasReceiptDesign} THEN ${JSON.stringify(receiptDesign)}::jsonb ELSE receipt_design END,
          phone=CASE WHEN ${hasReceiptDesign} THEN phone ELSE ${clean(b.phone,40)} END,
          email=CASE WHEN ${hasReceiptDesign} THEN email ELSE ${email} END,
          whatsapp=CASE WHEN ${hasReceiptDesign} THEN whatsapp ELSE ${clean(b.whatsapp,40)} END,
          location=CASE WHEN ${hasReceiptDesign} THEN location ELSE ${clean(b.location,160)} END,
          delivery_note=CASE WHEN ${hasReceiptDesign} THEN delivery_note ELSE ${clean(b.delivery_note,300)} END,
          instagram_url=CASE WHEN ${hasReceiptDesign} THEN instagram_url ELSE ${instagram} END,
          facebook_url=CASE WHEN ${hasReceiptDesign} THEN facebook_url ELSE ${facebook} END,
          updated_at=NOW()
        WHERE id=1
        RETURNING *
      `;
      return res.status(200).json({ settings });
    }
    res.setHeader('Allow', 'GET, PATCH');
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (error) {
    console.error('Admin shop settings error:', error);
    return res.status(500).json({ error: 'Unable to save shop details.' });
  }
}
