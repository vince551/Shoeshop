import { sql } from '../lib/db.js';
import { getCustomerUserId } from '../lib/customerAuth.js';
import { limitPublicRequest } from '../lib/publicRateLimit.js';

const clean=(v,max=2000)=>String(v??'').trim().slice(0,max);
async function sellerFor(userId){
  const [seller]=await sql`SELECT id,user_id,display_name,status FROM marketplace_sellers WHERE user_id=${userId} LIMIT 1`;
  return seller||null;
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'&&req.method!=='POST'){res.setHeader('Allow','GET, POST');return res.status(405).json({error:'Method not allowed.'});}
  const userId=await getCustomerUserId(req);
  if(!userId)return res.status(401).json({error:'Sign in to use ShoeShop messages.'});
  try{
    const sellerMode=String(req.query?.seller||'')==='1';
    const seller=sellerMode?await sellerFor(userId):null;
    if(sellerMode&&(!seller||seller.status!=='approved'))return res.status(403).json({error:'An approved seller account is required.'});
    const role=sellerMode?'seller':'customer';
    if(req.method==='GET'){
      if(!await limitPublicRequest(req,res,{scope:'marketplace-messages-read',maxAttempts:60}))return;
      const conversationId=Number(req.query?.conversation_id||0);
      if(conversationId>0){
        const [conversation]=await sql`SELECT c.id,c.customer_user_id,c.seller_id,c.product_id,c.status,c.escalation_reason,c.escalated_at,c.closed_at,p.name AS product_name,p.slug AS product_slug,s.display_name AS seller_name
          FROM marketplace_conversations c JOIN products p ON p.id=c.product_id JOIN marketplace_sellers s ON s.id=c.seller_id
          WHERE c.id=${conversationId} AND ${role}='customer' AND c.customer_user_id=${userId}
          OR c.id=${conversationId} AND ${role}='seller' AND c.seller_id=${seller?.id||0} LIMIT 1`;
        if(!conversation)return res.status(404).json({error:'Conversation not found.'});
        await sql`UPDATE marketplace_messages SET read_at=NOW() WHERE conversation_id=${conversationId} AND sender_role<>${role} AND read_at IS NULL`;
        const messages=await sql`SELECT id,sender_role,body,created_at,read_at FROM marketplace_messages WHERE conversation_id=${conversationId} ORDER BY created_at,id LIMIT 300`;
        return res.status(200).json({conversation,messages});
      }
      const conversations=sellerMode?await sql`SELECT c.id,c.status,c.escalation_reason,c.escalated_at,c.closed_at,c.last_message_at,p.name AS product_name,p.slug AS product_slug,
        (SELECT body FROM marketplace_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC,m.id DESC LIMIT 1) AS last_message,
        (SELECT COUNT(*)::int FROM marketplace_messages m WHERE m.conversation_id=c.id AND m.sender_role IN ('customer','admin') AND m.read_at IS NULL) AS unread_count
        FROM marketplace_conversations c JOIN products p ON p.id=c.product_id WHERE c.seller_id=${seller.id} ORDER BY c.last_message_at DESC LIMIT 100`
      :await sql`SELECT c.id,c.status,c.last_message_at,p.name AS product_name,p.slug AS product_slug,s.display_name AS seller_name,
        (SELECT body FROM marketplace_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC,m.id DESC LIMIT 1) AS last_message,
        (SELECT COUNT(*)::int FROM marketplace_messages m WHERE m.conversation_id=c.id AND m.sender_role IN ('seller','admin') AND m.read_at IS NULL) AS unread_count
        FROM marketplace_conversations c JOIN products p ON p.id=c.product_id JOIN marketplace_sellers s ON s.id=c.seller_id
        WHERE c.customer_user_id=${userId} ORDER BY c.last_message_at DESC LIMIT 100`;
      return res.status(200).json({conversations});
    }
    if(!await limitPublicRequest(req,res,{scope:'marketplace-messages-write',maxAttempts:25}))return;
    const body=req.body||{};
    let conversationId=Number(body.conversation_id||0);
    if(['close','reopen','escalate'].includes(body.action)){
      if(!Number.isSafeInteger(conversationId)||conversationId<1)return res.status(400).json({error:'Choose a conversation.'});
      const [thread]=await sql`SELECT id,seller_id,customer_user_id,status FROM marketplace_conversations WHERE id=${conversationId}
        AND customer_user_id=${userId} AND ${role}='customer'
        UNION ALL
        SELECT id,seller_id,customer_user_id,status FROM marketplace_conversations WHERE id=${conversationId} AND seller_id=${seller?.id||0} AND ${role}='seller' LIMIT 1`;
      if(!thread)return res.status(404).json({error:'Conversation not found.'});
      if(body.action==='close'){
        if(role!=='seller')return res.status(403).json({error:'Only the seller can close a conversation.'});
        if(thread.status==='escalated')return res.status(409).json({error:'Only ShoeShop support can resolve an escalated conversation.'});
        if(thread.status==='closed')return res.status(409).json({error:'This conversation is already closed.'});
        await sql`UPDATE marketplace_conversations SET status='closed',closed_at=NOW(),closed_by_role='seller',updated_at=NOW() WHERE id=${conversationId} AND status='open'`;
      }else if(body.action==='reopen'){
        if(thread.status!=='closed')return res.status(409).json({error:'Only a closed conversation can be reopened.'});
        await sql`UPDATE marketplace_conversations SET status='open',closed_at=NULL,closed_by_role=NULL,updated_at=NOW() WHERE id=${conversationId} AND status='closed'`;
      }else{
        const reason=clean(body.reason,500);
        if(reason.length<8)return res.status(400).json({error:'Explain the issue in at least 8 characters.'});
        if(thread.status==='escalated')return res.status(409).json({error:'This conversation has already been escalated.'});
        if(thread.status==='closed')return res.status(409).json({error:'Reopen this conversation before escalating it.'});
        const [escalated]=await sql`UPDATE marketplace_conversations SET status='escalated',escalation_reason=${reason},escalated_at=NOW(),closed_at=NULL,closed_by_role=NULL,updated_at=NOW() WHERE id=${conversationId} AND status='open' RETURNING id`;
        if(!escalated)return res.status(409).json({error:'This conversation has changed. Refresh it before escalating again.'});
        await sql`INSERT INTO marketplace_admin_notifications(notification_type,title,message,entity_type,entity_id)
          VALUES('customer_support_escalation','Customer support escalation',${'Conversation #'+conversationId+' needs administrator attention: '+reason},'conversation',${conversationId})`;
      }
      const [updated]=await sql`SELECT id,status,escalation_reason,escalated_at,closed_at FROM marketplace_conversations WHERE id=${conversationId}`;
      return res.status(200).json({conversation:updated,message:body.action==='escalate'?'Conversation escalated to ShoeShop support.':body.action==='close'?'Conversation closed.':'Conversation reopened.'});
    }
    const message=clean(body.message,2000);
    if(!message)return res.status(400).json({error:'Write a message first.'});
    if(body.action==='start'&&!sellerMode){
      const slug=clean(body.product_slug,180);
      if(!slug)return res.status(400).json({error:'Choose a product to ask about.'});
      const [product]=await sql`SELECT p.id,p.seller_id FROM products p JOIN marketplace_sellers s ON s.id=p.seller_id
        WHERE p.slug=${slug} AND p.active=TRUE AND p.listing_status='approved' AND s.status='approved' LIMIT 1`;
      if(!product)return res.status(404).json({error:'This marketplace product is no longer available.'});
      const [thread]=await sql`INSERT INTO marketplace_conversations(customer_user_id,seller_id,product_id,last_message_at)
        VALUES(${userId},${product.seller_id},${product.id},NOW())
        ON CONFLICT(customer_user_id,seller_id,product_id) DO UPDATE SET last_message_at=NOW(),updated_at=NOW()
        RETURNING id,status`;
      if(thread.status==='closed')return res.status(409).json({error:'Your previous conversation is closed. Reopen it from Messages before sending another message.'});
      conversationId=Number(thread.id);
    }
    if(!Number.isSafeInteger(conversationId)||conversationId<1)return res.status(400).json({error:'Choose a conversation.'});
    const [thread]=await sql`SELECT id FROM marketplace_conversations WHERE id=${conversationId}
      AND customer_user_id=${userId} AND ${role}='customer'
      UNION ALL
      SELECT id FROM marketplace_conversations WHERE id=${conversationId} AND seller_id=${seller?.id||0} AND ${role}='seller' LIMIT 1`;
    if(!thread)return res.status(404).json({error:'Conversation not found.'});
    const [state]=await sql`SELECT status FROM marketplace_conversations WHERE id=${conversationId}`;
    if(state?.status==='closed')return res.status(409).json({error:'This conversation is closed. Reopen it before sending another message.'});
    const [created]=await sql`INSERT INTO marketplace_messages(conversation_id,sender_user_id,sender_role,body)
      VALUES(${conversationId},${userId},${role},${message}) RETURNING id,sender_role,body,created_at,read_at`;
    await sql`UPDATE marketplace_conversations SET last_message_at=NOW(),updated_at=NOW() WHERE id=${conversationId}`;
    return res.status(201).json({message:created,conversation_id:conversationId});
  }catch(error){console.error('Marketplace messaging error:',error);return res.status(500).json({error:'Unable to process this message right now.'});}
}
