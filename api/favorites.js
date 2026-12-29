import { sql } from '../lib/db.js';
import { getCustomerUserId } from '../lib/customerAuth.js';

const productId = value => {
  const raw = String(value ?? '').trim();
  if (!/^[1-9][0-9]{0,17}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const userId = await getCustomerUserId(req);
    if (!userId) return res.status(401).json({ error: 'Sign in to manage your saved favourites.' });

    if (req.method === 'GET') {
      const favorites = await sql`
        SELECT p.id,p.slug,p.name,p.category,p.description,p.price_kes,p.original_price_kes,
          p.tag,p.tone,p.image_url,p.stock_quantity,p.active,
          COALESCE((SELECT json_agg(json_build_object('id',pv.id,'size',pv.size,'color',pv.color,'stock_quantity',pv.stock_quantity) ORDER BY pv.size,pv.color)
            FROM product_variants pv WHERE pv.product_id=p.id),'[]'::json) AS variants,
          f.created_at
        FROM public.marketplace_customer_favorites f
        JOIN public.products p ON p.id=f.product_id
        WHERE f.user_id=${userId}
        ORDER BY f.created_at DESC
      `;
      return res.status(200).json({ favorites });
    }

    const id = productId(req.body?.product_id);
    if (!id) return res.status(400).json({ error: 'Choose a valid product.' });

    if (req.method === 'POST') {
      const [product] = await sql`
        SELECT p.id FROM public.products p
        LEFT JOIN marketplace_sellers ms ON ms.id=p.seller_id
        WHERE p.id=${id} AND p.active=TRUE
          AND (p.seller_id IS NULL OR (
            ms.status='approved' AND p.listing_status='approved'
            AND (p.listing_plan_type='one_time' OR EXISTS (
              SELECT 1 FROM marketplace_seller_subscriptions ss
              WHERE ss.seller_id=p.seller_id AND ss.status='active' AND ss.expires_at>NOW()
            ))
          ))
        LIMIT 1
      `;
      if (!product) return res.status(404).json({ error: 'This product is no longer available to save.' });
      await sql`
        INSERT INTO public.marketplace_customer_favorites(user_id,product_id)
        VALUES (${userId},${id})
        ON CONFLICT (user_id,product_id) DO NOTHING
      `;
      return res.status(200).json({ saved: true, product_id: id });
    }

    const [removed] = await sql`
      DELETE FROM public.marketplace_customer_favorites
      WHERE user_id=${userId} AND product_id=${id}
      RETURNING product_id
    `;
    return res.status(200).json({ saved: false, product_id: id, removed: Boolean(removed) });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    console.error('Customer favourites error:', error);
    return res.status(500).json({ error: 'Unable to update saved favourites right now.' });
  }
}
