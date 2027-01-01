import { sql } from '../lib/db.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.query?.resource === 'settings') {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'Method not allowed.' });
    }
    try {
      const [settings] = await sql`
        SELECT business_name,phone,email,whatsapp,location,delivery_note,instagram_url,facebook_url
        FROM shop_settings WHERE id=1 LIMIT 1
      `;
      return res.status(200).json({ settings: settings || null });
    } catch (error) {
      console.error('Shop settings error:', error);
      return res.status(500).json({ error: 'Unable to load shop details.' });
    }
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const products = await sql`
      SELECT p.id, p.slug, p.name, p.category, p.description, CASE WHEN deal.discount_percent IS NOT NULL THEN ROUND((CASE WHEN p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW() THEN p.price_kes ELSE COALESCE(p.original_price_kes,p.price_kes) END)*(100-deal.discount_percent)/100.0)::int WHEN p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW() THEN p.price_kes ELSE COALESCE(p.original_price_kes,p.price_kes) END AS price_kes, CASE WHEN deal.discount_percent IS NOT NULL THEN (CASE WHEN p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW() THEN p.price_kes ELSE COALESCE(p.original_price_kes,p.price_kes) END) ELSE p.original_price_kes END AS original_price_kes, p.promotion_starts_at, p.promotion_ends_at, ((p.original_price_kes IS NOT NULL AND p.promotion_starts_at<=NOW() AND p.promotion_ends_at>NOW()) OR deal.discount_percent IS NOT NULL) AS promotion_active, deal.campaign_name,deal.discount_percent AS campaign_discount_percent,(deal.discount_percent IS NOT NULL) AS campaign_active, p.tag, p.tone, p.image_url, p.gallery_images, p.stock_quantity,
        COALESCE((SELECT COUNT(*)::int FROM product_reviews pr WHERE pr.product_id=p.id AND pr.status='approved'),0) AS review_count,
        (SELECT ROUND(AVG(pr.rating)::numeric,1) FROM product_reviews pr WHERE pr.product_id=p.id AND pr.status='approved') AS average_rating,
        COALESCE(ms.display_name,'ShoeShop Store') AS seller_name,
        ms.phone AS seller_phone,
        CASE WHEN ms.status='approved' AND ms.payment_details_status='approved' THEN ms.payment_details ELSE '{}'::jsonb END AS seller_payment_details,
        (p.seller_id IS NOT NULL) AS marketplace_listing,
        COALESCE((SELECT json_agg(json_build_object('id',pv.id,'size',pv.size,'color',pv.color,'color_hex',pv.color_hex,'stock_quantity',pv.stock_quantity,'price_kes',CASE WHEN deal.discount_percent IS NOT NULL THEN ROUND(pv.price_kes*(100-deal.discount_percent)/100.0)::int ELSE pv.price_kes END,'original_price_kes',CASE WHEN deal.discount_percent IS NOT NULL THEN pv.price_kes ELSE NULL END) ORDER BY pv.size,pv.color)
          FROM product_variants pv WHERE pv.product_id=p.id),'[]'::json) AS variants
      FROM products p
      LEFT JOIN LATERAL (
        SELECT c.name AS campaign_name,cp.discount_percent
        FROM marketplace_campaign_products cp JOIN marketplace_campaigns c ON c.id=cp.campaign_id
        WHERE cp.product_id=p.id AND cp.status='approved' AND c.status='active'
          AND c.starts_at<=NOW() AND c.ends_at>NOW()
        ORDER BY cp.discount_percent DESC,c.id DESC LIMIT 1
      ) deal ON TRUE
      LEFT JOIN marketplace_sellers ms ON ms.id=p.seller_id
      WHERE p.active = TRUE AND (p.seller_id IS NULL OR (ms.status='approved' AND p.listing_status='approved' AND (p.listing_plan_type='one_time' OR EXISTS (SELECT 1 FROM marketplace_seller_subscriptions ss WHERE ss.seller_id=p.seller_id AND ss.status='active' AND ss.expires_at>NOW()))))
      ORDER BY p.id ASC
    `;

    return res.status(200).json({ products });
  } catch (error) {
    console.error('Products API error:', error);
    return res.status(500).json({ error: 'Unable to load the product catalogue.' });
  }
}
