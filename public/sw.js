self.addEventListener('push',event=>{
  let data={};
  try{data=event.data?event.data.json():{}}catch{data={body:event.data?.text()||'Your order has an update.'}}
  const title=data.title||'Shoeshop order update';
  const options={
    body:data.body||'Your order has a new update.',
    icon:'/images/hero-shoe.webp',
    badge:'/images/hero-shoe.webp',
    tag:data.tag||'shoeshop-order-update',
    renotify:true,
    data:data.data||{url:'/'}
  };
  event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||'/',self.location.origin).href;
  event.waitUntil((async()=>{
    const clientsList=await clients.matchAll({type:'window',includeUncontrolled:true});
    for(const client of clientsList){
      if(new URL(client.url).origin===self.location.origin){
        await client.focus();
        if('navigate' in client)await client.navigate(target);
        return;
      }
    }
    await clients.openWindow(target);
  })());
});
