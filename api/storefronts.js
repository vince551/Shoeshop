import { sql } from '../lib/db.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','public, s-maxage=60, stale-while-revalidate=300');
  if(req.method!=='GET') {
    res.setHeader('Allow','GET');
    return res.status(405).json({error:'Method not allowed.'});
  }
  try {
    const sellers = await sql`
      SELECT s.id,s.store_slug,s.display_name,s.bio,
        COUNT(DISTINCT p.id)::INTEGER AS product_count,
        COALESCE(
          ARRAY_AGG(DISTINCT p.category) FILTER (WHERE p.category IS NOT NULL),
          ARRAY[]::TEXT[]
        ) AS categories
      FROM marketplace_sellers s
      JOIN products p ON p.seller_id=s.id
      WHERE s.status='approved'
        AND s.store_slug IS NOT NULL
        AND p.active=TRUE
        AND p.listing_status='approved'
        AND (
          p.listing_plan_type='one_time'
          OR EXISTS (
            SELECT 1 FROM marketplace_seller_subscriptions ss
            WHERE ss.seller_id=s.id AND ss.status='active' AND ss.expires_at>NOW()
          )
        )
      GROUP BY s.id,s.store_slug,s.display_name,s.bio
      ORDER BY COUNT(DISTINCT p.id) DESC, s.display_name ASC
      LIMIT 60
    `;
    return res.status(200).json({sellers});
  } catch(error) {
    console.error('Public seller directory error:',error);
    return res.status(500).json({error:'Unable to load independent sellers.'});
  }
}
