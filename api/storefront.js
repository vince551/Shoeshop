import { sql } from '../lib/db.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','public, s-maxage=60, stale-while-revalidate=300');
  if(req.method!=='GET') {
    res.setHeader('Allow','GET');
    return res.status(405).json({error:'Method not allowed.'});
  }
  const slug=String(req.query?.slug||'').trim().toLowerCase();
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>100)
    return res.status(400).json({error:'Enter a valid seller storefront link.'});
  try {
    const [seller]=await sql`
      SELECT id,store_slug,display_name,bio,phone,created_at
      FROM marketplace_sellers
      WHERE store_slug=${slug} AND status='approved'
      LIMIT 1
    `;
    if(!seller)return res.status(404).json({error:'This seller storefront is unavailable.'});
    const products=await sql`
      SELECT p.id,p.slug,p.name,p.category,p.description,
        CASE WHEN p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW()
          THEN p.price_kes ELSE COALESCE(p.original_price_kes,p.price_kes) END AS price_kes,
        p.original_price_kes,p.promotion_starts_at,p.promotion_ends_at,
        (p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW()) AS promotion_active,
        p.tag,p.tone,p.image_url,p.gallery_images,p.stock_quantity,
        COALESCE((SELECT json_agg(json_build_object(
          'id',v.id,'size',v.size,'color',v.color,'color_hex',v.color_hex,
          'stock_quantity',v.stock_quantity,'price_kes',v.price_kes
        ) ORDER BY v.size,v.color) FROM product_variants v WHERE v.product_id=p.id),'[]'::json) AS variants
      FROM products p
      WHERE p.seller_id=${seller.id} AND p.active=TRUE AND p.listing_status='approved'
        AND (p.listing_plan_type='one_time' OR EXISTS(
          SELECT 1 FROM marketplace_seller_subscriptions ss
          WHERE ss.seller_id=p.seller_id AND ss.status='active' AND ss.expires_at>NOW()
        ))
      ORDER BY p.created_at DESC
    `;
    return res.status(200).json({seller,products});
  } catch(error) {
    console.error('Public seller storefront error:',error);
    return res.status(500).json({error:'Unable to load this seller storefront.'});
  }
}
