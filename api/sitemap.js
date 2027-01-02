import { sql } from '../lib/db.js';

const SITE_URL='https://shoeshopkenya.co.ke';

function xmlEscape(value) {
  return String(value||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
}

export default async function handler(req,res) {
  if(req.method!=='GET') {
    res.setHeader('Allow','GET');
    return res.status(405).send('Method not allowed.');
  }

  res.setHeader('Content-Type','application/xml; charset=utf-8');
  res.setHeader('Cache-Control','public, s-maxage=3600, stale-while-revalidate=86400');

  try {
    const products=await sql`
      SELECT p.slug
      FROM products p
      LEFT JOIN marketplace_sellers ms ON ms.id=p.seller_id
      WHERE p.active=TRUE
        AND p.slug IS NOT NULL
        AND (
          p.seller_id IS NULL
          OR (
            ms.status='approved'
            AND p.listing_status='approved'
            AND (
              p.listing_plan_type='one_time'
              OR EXISTS (
                SELECT 1 FROM marketplace_seller_subscriptions ss
                WHERE ss.seller_id=p.seller_id
                  AND ss.status='active'
                  AND ss.expires_at>NOW()
              )
            )
          )
        )
      ORDER BY p.created_at DESC
    `;

    const sellers=await sql`
      SELECT s.store_slug
      FROM marketplace_sellers s
      WHERE s.status='approved'
        AND s.store_slug IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM products p
          WHERE p.seller_id=s.id
            AND p.active=TRUE
            AND p.listing_status='approved'
            AND (
              p.listing_plan_type='one_time'
              OR EXISTS (
                SELECT 1 FROM marketplace_seller_subscriptions ss
                WHERE ss.seller_id=s.id
                  AND ss.status='active'
                  AND ss.expires_at>NOW()
              )
            )
        )
      ORDER BY s.display_name ASC
    `;

    const urls=[
      {loc:SITE_URL+'/',changefreq:'daily',priority:'1.0'},
      ...products.map(product=>({loc:SITE_URL+'/product/'+encodeURIComponent(product.slug),changefreq:'daily',priority:'0.8'})),
      ...sellers.map(seller=>({loc:SITE_URL+'/shop/'+encodeURIComponent(seller.store_slug),changefreq:'daily',priority:'0.7'}))
    ];
    const body='<?xml version="1.0" encoding="UTF-8"?>\n'
      +'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      +urls.map(url=>'  <url><loc>'+xmlEscape(url.loc)+'</loc><changefreq>'+url.changefreq+'</changefreq><priority>'+url.priority+'</priority></url>').join('\n')
      +'\n</urlset>';

    return res.status(200).send(body);
  } catch(error) {
    console.error('Dynamic sitemap error:',error);
    return res.status(500).send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+SITE_URL+'/</loc></url></urlset>');
  }
}
