import { sql } from '../db.js';
import { requireAdmin } from '../adminAuth.js';

const clean = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const slugify = value => clean(value, 120).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const normalizeVariants = value => {
  if (!Array.isArray(value)) return null;
  if (value.length > 100) return null;
  const rows = value.map(v => ({
    size: clean(v.size, 20),
    color: clean(v.color, 40),
    color_hex: clean(v.color_hex, 7),
    stock_quantity: Number(v.stock_quantity),
    price_kes: Number(v.price_kes)
  }));
  const keys = rows.map(v => v.size.toLowerCase() + '|' + v.color.toLowerCase());
  if (rows.some(v => !v.size || !v.color || !/^#[0-9a-f]{6}$/i.test(v.color_hex) || !Number.isSafeInteger(v.stock_quantity) || v.stock_quantity < 0 || !Number.isSafeInteger(v.price_kes) || v.price_kes < 1)) return null;
  if (new Set(keys).size !== keys.length) return null;
  return rows;
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!requireAdmin(req, res)) return;

  try {
    if (req.method === 'GET') {
      const products = await sql`SELECT p.id,p.slug,p.name,p.category,p.description,p.price_kes,p.original_price_kes,p.promotion_starts_at,p.promotion_ends_at,p.tag,p.tone,p.image_url,p.active,p.stock_quantity,COALESCE((SELECT json_agg(json_build_object('id',pv.id,'size',pv.size,'color',pv.color,'color_hex',pv.color_hex,'stock_quantity',pv.stock_quantity,'price_kes',pv.price_kes) ORDER BY pv.size,pv.color) FROM product_variants pv WHERE pv.product_id=p.id),'[]'::json) AS variants FROM products p WHERE p.seller_id IS NULL ORDER BY p.created_at DESC`;
      return res.status(200).json({ products });
    }

    if (req.method === 'POST') {
      const b = req.body || {};
      const variants = Array.isArray(b.variants) ? normalizeVariants(b.variants) : [];
      if (Array.isArray(b.variants) && variants === null) return res.status(400).json({ error: 'Check each variant: use a unique size and colour, a valid swatch and a whole-number stock quantity.' });
      const name = clean(b.name, 140);
      const category = clean(b.category, 60);
      const regularPrice = Number(b.regular_price_kes ?? b.original_price_kes ?? b.price_kes);
      const promotionPriceInput = b.promotion_price_kes ?? (b.original_price_kes != null ? b.price_kes : '');
      const hasPromotion = promotionPriceInput !== '' && promotionPriceInput != null;
      const price = hasPromotion ? Number(promotionPriceInput) : regularPrice;
      const originalPrice = hasPromotion ? regularPrice : null;
      const startsAt = clean(b.promotion_starts_at, 50) || null;
      const endsAt = clean(b.promotion_ends_at, 50) || null;
      const startDate = startsAt ? new Date(startsAt) : null;
      const endDate = endsAt ? new Date(endsAt) : null;
      const promotionInvalid = hasPromotion
        ? (!Number.isSafeInteger(regularPrice) || regularPrice < 1 || !Number.isSafeInteger(price) || price < 1 || price >= regularPrice || !startsAt || !endsAt || Number.isNaN(startDate?.getTime()) || Number.isNaN(endDate?.getTime()) || endDate <= startDate)
        : Boolean(startsAt || endsAt);
      const stock = b.stock_quantity === '' || b.stock_quantity == null ? null : Number(b.stock_quantity);
      if (!name || !category || !Number.isSafeInteger(price) || price < 0 || promotionInvalid || (stock !== null && (!Number.isSafeInteger(stock) || stock < 0))) {
        return res.status(400).json({ error: 'Enter a valid regular price. For a promotion, enter a lower promotional price and both valid start and end dates.' });
      }
      const slug = slugify(b.slug || name);
      if (!slug) return res.status(400).json({ error: 'A valid product slug is required.' });
      const [product] = await sql`
        INSERT INTO products (slug,name,category,description,price_kes,original_price_kes,promotion_starts_at,promotion_ends_at,tag,tone,image_url,stock_quantity,active)
        VALUES (${slug},${name},${category},${clean(b.description,2000)},${price},${originalPrice},${startsAt},${endsAt},${clean(b.tag,60)||null},${clean(b.tone,40)||'tan'},${clean(b.image_url,1000)||null},${stock},TRUE)
        RETURNING *
      `;
      if (Array.isArray(b.variants)) await sql`SELECT save_product_variants(${product.id}, ${JSON.stringify(variants)}::jsonb)`;
      const [saved] = await sql`SELECT COALESCE(json_agg(json_build_object('id',id,'size',size,'color',color,'color_hex',color_hex,'stock_quantity',stock_quantity,'price_kes',price_kes) ORDER BY size,color),'[]'::json) AS variants FROM product_variants WHERE product_id=${product.id}`;
      product.variants = saved.variants;
      return res.status(201).json({ product });
    }

    if (req.method === 'PATCH') {
      const b = req.body || {};
      const variants = Array.isArray(b.variants) ? normalizeVariants(b.variants) : [];
      if (Array.isArray(b.variants) && variants === null) return res.status(400).json({ error: 'Check each variant: use a unique size and colour, a valid swatch and a whole-number stock quantity.' });
      const id = Number(b.id);
      const name = clean(b.name, 140);
      const category = clean(b.category, 60);
      const regularPrice = Number(b.regular_price_kes ?? b.original_price_kes ?? b.price_kes);
      const promotionPriceInput = b.promotion_price_kes ?? (b.original_price_kes != null ? b.price_kes : '');
      const hasPromotion = promotionPriceInput !== '' && promotionPriceInput != null;
      const price = hasPromotion ? Number(promotionPriceInput) : regularPrice;
      const originalPrice = hasPromotion ? regularPrice : null;
      const startsAt = clean(b.promotion_starts_at, 50) || null;
      const endsAt = clean(b.promotion_ends_at, 50) || null;
      const startDate = startsAt ? new Date(startsAt) : null;
      const endDate = endsAt ? new Date(endsAt) : null;
      const promotionInvalid = hasPromotion
        ? (!Number.isSafeInteger(regularPrice) || regularPrice < 1 || !Number.isSafeInteger(price) || price < 1 || price >= regularPrice || !startsAt || !endsAt || Number.isNaN(startDate?.getTime()) || Number.isNaN(endDate?.getTime()) || endDate <= startDate)
        : Boolean(startsAt || endsAt);
      const stock = b.stock_quantity === '' || b.stock_quantity == null ? null : Number(b.stock_quantity);
      if (!Number.isSafeInteger(id) || id < 1 || !name || !category || !Number.isSafeInteger(price) || price < 0 || (stock !== null && (!Number.isSafeInteger(stock) || stock < 0))) {
        return res.status(400).json({ error: 'A valid product ID, name, category and price are required.' });
      }
      const [product] = await sql`
        UPDATE products SET
          name=${name}, slug=${slugify(b.slug || name)}, category=${category},
          description=${clean(b.description,2000)}, price_kes=${price},
          original_price_kes=${originalPrice}, promotion_starts_at=${startsAt}, promotion_ends_at=${endsAt},
          tag=${clean(b.tag,60)||null}, tone=${clean(b.tone,40)||'tan'},
          image_url=${clean(b.image_url,1000)||null},
          stock_quantity=${stock},
          active=${b.active !== false}, updated_at=NOW()
        WHERE id=${id} AND seller_id IS NULL
        RETURNING *
      `;
      if (!product) return res.status(404).json({ error: 'Product not found.' });
      if (Array.isArray(b.variants)) await sql`SELECT save_product_variants(${id}, ${JSON.stringify(variants)}::jsonb)`;
      const [saved] = await sql`SELECT COALESCE(json_agg(json_build_object('id',id,'size',size,'color',color,'color_hex',color_hex,'stock_quantity',stock_quantity,'price_kes',price_kes) ORDER BY size,color),'[]'::json) AS variants FROM product_variants WHERE product_id=${id}`;
      product.variants = saved.variants;
      return res.status(200).json({ product });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.body?.id);
      if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'A valid product ID is required.' });
      const [result] = await sql`
        WITH target AS MATERIALIZED (
          SELECT id FROM products WHERE id=${id} AND seller_id IS NULL FOR UPDATE
        ), deleted AS (
          DELETE FROM products p
          USING target t
          WHERE p.id=t.id
            AND NOT EXISTS (
              SELECT 1
              FROM order_items oi
              JOIN orders o ON o.id=oi.order_id
              WHERE oi.product_id=p.id
                AND o.status NOT IN ('completed','cancelled')
            )
          RETURNING p.id
        )
        SELECT (SELECT id FROM target) AS target_id, (SELECT id FROM deleted) AS deleted_id
      `;
      if (!result?.target_id) return res.status(404).json({ error: 'Product not found.' });
      if (!result.deleted_id) return res.status(409).json({ error: 'This product is part of an active order. Complete or cancel that order before deleting the product.' });
      return res.status(200).json({ deleted: true });
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'That product URL/slug or size/colour combination is already in use.' });
    if (error.code === '22023' || error.code === 'P0002') return res.status(409).json({ error: error.message });
    console.error('Admin products error:', error);
    return res.status(500).json({ error: 'Unable to manage products right now.' });
  }
}
