import { sql } from '../lib/db.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const products = await sql`
      SELECT id, slug, name, category, description, price_kes, tag, tone, image_url, stock_quantity
      FROM products
      WHERE active = TRUE
      ORDER BY id ASC
    `;

    return res.status(200).json({ products });
  } catch (error) {
    console.error('Products API error:', error);
    return res.status(500).json({ error: 'Unable to load the product catalogue.' });
  }
}
