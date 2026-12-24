import { sql } from '../../lib/db.js';
import { requireAdmin } from '../../lib/adminAuth.js';

const clean = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const slugify = value => clean(value, 120).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!requireAdmin(req, res)) return;

  try {
    if (req.method === 'GET') {
      const products = await sql`SELECT id,slug,name,category,description,price_kes,tag,tone,image_url,active,stock_quantity FROM products ORDER BY created_at DESC`;
      return res.status(200).json({ products });
    }

    if (req.method === 'POST') {
      const b = req.body || {};
      const name = clean(b.name, 140);
      const category = clean(b.category, 60);
      const price = Number(b.price_kes);
      const stock = b.stock_quantity === '' || b.stock_quantity == null ? null : Number(b.stock_quantity);
      if (!name || !category || !Number.isSafeInteger(price) || price < 0 || (stock !== null && (!Number.isSafeInteger(stock) || stock < 0))) {
        return res.status(400).json({ error: 'Product name, category and a valid KSh price are required.' });
      }
      const slug = slugify(b.slug || name);
      if (!slug) return res.status(400).json({ error: 'A valid product slug is required.' });
      const [product] = await sql`
        INSERT INTO products (slug,name,category,description,price_kes,tag,tone,image_url,stock_quantity,active)
        VALUES (${slug},${name},${category},${clean(b.description,2000)},${price},${clean(b.tag,60)||null},${clean(b.tone,40)||'tan'},${clean(b.image_url,1000)||null},${stock},TRUE)
        RETURNING *
      `;
      return res.status(201).json({ product });
    }

    if (req.method === 'PATCH') {
      const b = req.body || {};
      const id = Number(b.id);
      const name = clean(b.name, 140);
      const category = clean(b.category, 60);
      const price = Number(b.price_kes);
      const stock = b.stock_quantity === '' || b.stock_quantity == null ? null : Number(b.stock_quantity);
      if (!Number.isSafeInteger(id) || id < 1 || !name || !category || !Number.isSafeInteger(price) || price < 0 || (stock !== null && (!Number.isSafeInteger(stock) || stock < 0))) {
        return res.status(400).json({ error: 'A valid product ID, name, category and price are required.' });
      }
      const [product] = await sql`
        UPDATE products SET
          name=${name}, slug=${slugify(b.slug || name)}, category=${category},
          description=${clean(b.description,2000)}, price_kes=${price},
          tag=${clean(b.tag,60)||null}, tone=${clean(b.tone,40)||'tan'},
          image_url=${clean(b.image_url,1000)||null},
          stock_quantity=${stock},
          active=${b.active !== false}, updated_at=NOW()
        WHERE id=${id}
        RETURNING *
      `;
      if (!product) return res.status(404).json({ error: 'Product not found.' });
      return res.status(200).json({ product });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.body?.id);
      if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'A valid product ID is required.' });
      const [product] = await sql`UPDATE products SET active=FALSE, updated_at=NOW() WHERE id=${id} RETURNING id`;
      if (!product) return res.status(404).json({ error: 'Product not found.' });
      return res.status(200).json({ archived: true });
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'That product URL/slug is already in use.' });
    console.error('Admin products error:', error);
    return res.status(500).json({ error: 'Unable to manage products right now.' });
  }
}
