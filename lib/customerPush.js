import webpush from 'web-push';
import { sql } from './db.js';

let configured=false;
function configure(){
  if(configured)return true;
  const publicKey=process.env.VAPID_PUBLIC_KEY;
  const privateKey=process.env.VAPID_PRIVATE_KEY;
  const subject=process.env.VAPID_SUBJECT;
  if(!publicKey||!privateKey||!subject)return false;
  webpush.setVapidDetails(subject,publicKey,privateKey);
  configured=true;
  return true;
}

export async function sendCustomerOrderPush(orderId,sellerOrderId,status){
  if(!configure())return {sent:0,skipped:'vapid_not_configured'};
  const [event]=await sql`
    SELECT n.title,n.message,o.customer_user_id,o.order_number
    FROM marketplace_customer_order_notifications n
    JOIN orders o ON o.id=n.order_id
    WHERE n.order_id=${orderId} AND n.seller_order_id=${sellerOrderId} AND n.status=${status}
    ORDER BY n.created_at DESC,n.id DESC LIMIT 1
  `;
  if(!event?.customer_user_id)return {sent:0,skipped:'no_customer_event'};
  const subscriptions=await sql`SELECT id,endpoint,p256dh,auth FROM marketplace_customer_push_subscriptions WHERE user_id=${event.customer_user_id}`;
  const payload=JSON.stringify({
    title:event.title||'Shoeshop order update',
    body:event.message||'Your order has a new update.',
    tag:'shoeshop-order-'+event.order_number,
    data:{url:'/',orderNumber:event.order_number}
  });
  let sent=0;
  await Promise.all(subscriptions.map(async sub=>{
    try{
      await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},payload,{TTL:60*60});
      sent++;
    }catch(error){
      if(error.statusCode===404||error.statusCode===410){
        await sql`DELETE FROM marketplace_customer_push_subscriptions WHERE id=${sub.id}`;
      }else{
        console.error('Customer push delivery failed:',error.statusCode||error.message);
      }
    }
  }));
  return {sent};
}
