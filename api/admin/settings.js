import { sql } from '../../lib/db.js';
import { requireAdmin } from '../../lib/adminAuth.js';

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
      const email = clean(b.email, 160);
      const instagram = safeUrl(b.instagram_url);
      const facebook = safeUrl(b.facebook_url);
      if (!businessName || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || instagram === null || facebook === null) {
        return res.status(400).json({ error: 'Check the business name, email and social links. Social links must use HTTPS.' });
      }
      const [settings] = await sql`
        UPDATE shop_settings SET
          business_name=${businessName},
          phone=${clean(b.phone,40)},
          email=${email},
          whatsapp=${clean(b.whatsapp,40)},
          location=${clean(b.location,160)},
          delivery_note=${clean(b.delivery_note,300)},
          instagram_url=${instagram},
          facebook_url=${facebook},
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
