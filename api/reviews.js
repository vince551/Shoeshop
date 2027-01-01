import { sql } from '../lib/db.js';
import { getCustomerUserId } from '../lib/customerAuth.js';
import { limitPublicRequest } from '../lib/publicRateLimit.js';

const clean=(v,max=1200)=>String(v??'').trim().slice(0,max);
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'){
    if(String(req.query?.mine||'')==='1'){
      const userId=await getCustomerUserId(req);
      if(!userId)return res.status(401).json({error:'Sign in to view your reviews.'});
      try{
        const reviews=await sql`SELECT r.id,r.rating,r.review_title,r.review_body,r.status,r.moderation_note,r.seller_response,r.seller_response_at,r.created_at,r.moderated_at,p.name AS product_name,p.slug AS product_slug,o.order_number
          FROM product_reviews r JOIN products p ON p.id=r.product_id JOIN orders o ON o.id=r.order_id
          WHERE r.customer_user_id=${userId} ORDER BY r.created_at DESC LIMIT 100`;
        return res.status(200).json({reviews});
      }catch(e){console.error('Customer review history error:',e);return res.status(500).json({error:'Unable to load your reviews.'});}
    }
    const slug=clean(req.query?.slug,180);
    if(!slug)return res.status(400).json({error:'Choose a product.'});
    try{
      const reviews=await sql`SELECT r.id,r.customer_name,r.rating,r.review_title,r.review_body,r.seller_response,r.seller_response_at,s.display_name AS seller_name,r.created_at
        FROM product_reviews r JOIN products p ON p.id=r.product_id LEFT JOIN marketplace_sellers s ON s.id=p.seller_id
        WHERE p.slug=${slug} AND p.active=TRUE AND r.status='approved'
        ORDER BY r.created_at DESC LIMIT 50`;
      const [summary]=await sql`SELECT COUNT(*)::int AS review_count,ROUND(AVG(r.rating),1)::numeric AS average_rating
        FROM product_reviews r JOIN products p ON p.id=r.product_id
        WHERE p.slug=${slug} AND p.active=TRUE AND r.status='approved'`;
      return res.status(200).json({reviews,summary:summary||{review_count:0,average_rating:null}});
    }catch(e){console.error('Public product reviews error:',e);return res.status(500).json({error:'Unable to load reviews.'});}
  }
  if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return res.status(405).json({error:'Method not allowed.'});}
  if(!await limitPublicRequest(req,res,{scope:'product-review',maxAttempts:8}))return;
  const userId=await getCustomerUserId(req);
  if(!userId)return res.status(401).json({error:'Sign in to leave a review.'});
  const b=req.body||{},slug=clean(b.slug,180),rating=Number(b.rating),title=clean(b.title,100),body=clean(b.body,1200);
  if(!slug||!Number.isInteger(rating)||rating<1||rating>5||body.length<10)return res.status(400).json({error:'Choose a rating and write at least 10 characters.'});
  try{
    const [review]=await sql`INSERT INTO product_reviews(product_id,order_id,customer_user_id,customer_name,rating,review_title,review_body)
      SELECT p.id,o.id,o.customer_user_id,LEFT(COALESCE(NULLIF(BTRIM(o.customer_name),''),'Verified customer'),100),${rating},${title},${body}
      FROM products p JOIN order_items i ON i.product_id=p.id JOIN orders o ON o.id=i.order_id
      WHERE p.slug=${slug} AND p.active=TRUE AND o.customer_user_id=${userId}
        AND o.payment_status='paid' AND o.status NOT IN ('cancelled')
      ORDER BY o.created_at DESC LIMIT 1
      ON CONFLICT(order_id,product_id,customer_user_id) DO NOTHING
      RETURNING id,rating,review_title,review_body,created_at,status`;
    if(!review){
      const [purchase]=await sql`SELECT EXISTS(SELECT 1 FROM products p JOIN order_items i ON i.product_id=p.id JOIN orders o ON o.id=i.order_id WHERE p.slug=${slug} AND o.customer_user_id=${userId} AND o.payment_status='paid' AND o.status<>'cancelled') AS purchased`;
      if(!purchase?.purchased)return res.status(403).json({error:'Only customers with a paid order for this product can review it.'});
      return res.status(409).json({error:'You have already submitted a review for this product.'});
    }
    return res.status(201).json({review,message:'Thanks. Your review is awaiting moderation before it appears publicly.'});
  }catch(e){console.error('Product review submission error:',e);return res.status(500).json({error:'Unable to submit your review right now.'});}
}
