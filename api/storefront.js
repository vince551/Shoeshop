import { sql } from '../lib/db.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','public, s-maxage=15, stale-while-revalidate=30');
  if(req.method!=='GET') {
    res.setHeader('Allow','GET');
    return res.status(405).json({error:'Method not allowed.'});
  }
  const slug=String(req.query?.slug||'').trim().toLowerCase();
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>100)
    return res.status(400).json({error:'Enter a valid seller storefront link.'});
  try {
    const [seller]=await sql`
      SELECT id,store_slug,display_name,bio,phone,
        jsonb_build_object(
          'delivery_enabled',COALESCE((delivery_settings->>'delivery_enabled')::boolean,true),
          'collection_enabled',COALESCE((delivery_settings->>'collection_enabled')::boolean,true),
          'delivery_fee_kes',COALESCE((delivery_settings->>'delivery_fee_kes')::integer,0),
          'free_delivery_from_kes',delivery_settings->'free_delivery_from_kes',
          'delivery_areas',COALESCE(delivery_settings->'delivery_areas','[]'::jsonb),
          'estimated_days_min',COALESCE((delivery_settings->>'estimated_days_min')::integer,1),
          'estimated_days_max',COALESCE((delivery_settings->>'estimated_days_max')::integer,3)
        ) AS delivery_settings,created_at
      FROM marketplace_sellers
      WHERE store_slug=${slug} AND status='approved'
      LIMIT 1
    `;
    if(!seller)return res.status(404).json({error:'This seller storefront is unavailable.'});
    const products=await sql`
      SELECT p.id,p.slug,p.name,p.category,p.description,
        CASE WHEN deal.discount_percent IS NOT NULL THEN ROUND(COALESCE(p.original_price_kes,p.price_kes)*(100-deal.discount_percent)/100.0)::int
          WHEN p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW()
          THEN p.price_kes ELSE COALESCE(p.original_price_kes,p.price_kes) END AS price_kes,
        CASE WHEN deal.discount_percent IS NOT NULL THEN COALESCE(p.original_price_kes,p.price_kes) ELSE p.original_price_kes END AS original_price_kes,
        p.promotion_starts_at,p.promotion_ends_at,
        ((p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW()) OR deal.discount_percent IS NOT NULL) AS promotion_active,
        deal.campaign_name,deal.discount_percent AS campaign_discount_percent,(deal.discount_percent IS NOT NULL) AS campaign_active,
        p.tag,p.tone,p.image_url,p.gallery_images,p.stock_quantity,
        COALESCE((SELECT json_agg(json_build_object(
          'id',v.id,'size',v.size,'color',v.color,'color_hex',v.color_hex,
          'stock_quantity',v.stock_quantity,'price_kes',CASE WHEN deal.discount_percent IS NOT NULL THEN ROUND(v.price_kes*(100-deal.discount_percent)/100.0)::int ELSE v.price_kes END
        ) ORDER BY v.size,v.color) FROM product_variants v WHERE v.product_id=p.id),'[]'::json) AS variants
      FROM products p
      LEFT JOIN LATERAL (
        SELECT c.name AS campaign_name,cp.discount_percent
        FROM marketplace_campaign_products cp JOIN marketplace_campaigns c ON c.id=cp.campaign_id
        WHERE cp.product_id=p.id AND cp.status='approved' AND c.status='active'
          AND c.starts_at<=NOW() AND c.ends_at>NOW()
        ORDER BY cp.discount_percent DESC,c.id DESC LIMIT 1
      ) deal ON TRUE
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
