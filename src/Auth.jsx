import React,{useEffect,useState} from 'react';
import{createRoot}from'react-dom/client';
import{ArrowLeft,ArrowRight,LogOut,ShieldCheck,UserRound,Eye,EyeOff,Heart}from'lucide-react';
import{authClient}from'./authClient.js';
import'./styles.css';

const ORDER_STAGES=[
 {status:'pending',label:'Order received'},
 {status:'confirmed',label:'Order confirmed'},
 {status:'processing',label:'Being prepared'},
 {status:'ready',label:'Ready for delivery'},
 {status:'completed',label:'Completed'}
];
const orderStatusHelp=value=>({
 pending:'We have received your order. The workshop will review the details and confirm it shortly.',
 confirmed:'Your order has been accepted and is waiting to be prepared.',
 processing:'The workshop is preparing your shoes and checking the order before handover.',
 ready:'Your order is ready. The shop will coordinate delivery or collection with you.',
 completed:'This order has been marked as completed. Thank you for shopping with us!',
 cancelled:'This order is cancelled. Contact the shop if you need help with a payment or refund.'
}[String(value||'').toLowerCase()]||'The shop will update this order as it moves through fulfilment.');
const paymentStatusHelp=value=>({
 not_started:'No payment has been recorded yet.',
 pending_payment:'Payment is still awaiting confirmation. Contact the shop if you have already paid.',
 paid:'The shop has recorded this payment as received.',
 failed:'The payment was not completed. Contact the shop before trying another payment method.',
 refunded:'A refund has been recorded for this order.'
}[String(value||'').toLowerCase()]||'Payment updates are handled separately from order preparation.');
const requestStatusHelp=value=>({
 new:'Your request has been received. The workshop will review the details and contact you.',
 pending:'Your request is awaiting workshop review. We will update you when it has been assessed.',
 contacted:'The workshop has contacted you about this request. Check your messages for the latest details.',
 in_progress:'Work on your request is underway. The workshop will share another update when its status changes.',
 completed:'The workshop has marked this request as completed. Contact the shop if you need any follow-up.',
 accepted:'You accepted the quotation. The workshop can now proceed with the agreed work.',
 declined:'You declined the quotation. Contact the shop if you would like to discuss another option.'
}[String(value||'').toLowerCase()]||'The workshop will update this request as it progresses.');
const decisionLabel=value=>({
 pending:'Awaiting your decision',accepted:'Quotation accepted',declined:'Quotation declined'
}[String(value||'pending').toLowerCase()]||String(value||'Awaiting your decision').replaceAll('_',' '));
const decisionHelp=value=>({
 pending:'Review the quotation and respond using the customer quotation page.',
 accepted:'You accepted this quotation. The workshop can proceed with the agreed work.',
 declined:'You declined this quotation. Contact the shop if you would like to discuss alternatives.'
}[String(value||'pending').toLowerCase()]||'Contact the shop if you need help with this quotation.');
const sellerFulfilmentLabel=value=>({pending:'Awaiting seller acceptance',accepted:'Accepted by seller',preparing:'Being prepared',ready:'Ready for delivery',delivered:'Delivered',cancelled:'Cancelled'}[String(value||'').toLowerCase()]||String(value||'Update').replaceAll('_',' '));
const statusLabel=value=>({
 pending:'Order received',confirmed:'Order confirmed',processing:'Being prepared',
 ready:'Ready for delivery',completed:'Completed',cancelled:'Cancelled',
 not_started:'Not yet paid',pending_payment:'Payment pending',paid:'Paid',
 failed:'Payment failed',refunded:'Refunded'
}[String(value||'').toLowerCase()]||String(value||'').replaceAll('_',' '));

function AuthPage(){
 const path=window.location.pathname;
 const[mode,setMode]=useState(path==='/register'?'register':path==='/account'?'account':path==='/forgot-password'?'forgot':path==='/reset-password'?'reset':'login');
 const[showPassword,setShowPassword]=useState(false),[showResetPassword,setShowResetPassword]=useState(false),[showConfirmResetPassword,setShowConfirmResetPassword]=useState(false),[showCurrentPassword,setShowCurrentPassword]=useState(false),[showNewPassword,setShowNewPassword]=useState(false),[showConfirmChangePassword,setShowConfirmChangePassword]=useState(false);
 const[role]=useState(new URLSearchParams(window.location.search).get('owner')==='1'?'owner':'customer');
 const[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState('');
 const[session,setSession]=useState(null),[sessionChecked,setSessionChecked]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const[orders,setOrders]=useState([]),[requests,setRequests]=useState([]),[ordersLoading,setOrdersLoading]=useState(false),[ordersError,setOrdersError]=useState(''),[orderFilter,setOrderFilter]=useState('all'),[reorderBusy,setReorderBusy]=useState(''),[reorderMessage,setReorderMessage]=useState(''),[orderCancelBusy,setOrderCancelBusy]=useState('');
 const[favorites,setFavorites]=useState([]),[favoritesLoading,setFavoritesLoading]=useState(false),[favoritesError,setFavoritesError]=useState(''),[favoriteRemoveBusy,setFavoriteRemoveBusy]=useState('');
 const[myReviews,setMyReviews]=useState([]),[myReviewsLoading,setMyReviewsLoading]=useState(false),[myReviewsError,setMyReviewsError]=useState('');
 const[messageThreads,setMessageThreads]=useState([]),[messageThreadsLoading,setMessageThreadsLoading]=useState(false),[messageThreadsError,setMessageThreadsError]=useState(''),[activeMessage,setActiveMessage]=useState(null),[messageHistory,setMessageHistory]=useState([]),[messageDraft,setMessageDraft]=useState(''),[messageBusy,setMessageBusy]=useState(false),[messageActionBusy,setMessageActionBusy]=useState(false);const [showEscalationForm,setShowEscalationForm]=useState(false),[escalationReason,setEscalationReason]=useState('');
 const[newPassword,setNewPassword]=useState(''),[confirmPassword,setConfirmPassword]=useState('');
 const[profileName,setProfileName]=useState(''),[profileEmail,setProfileEmail]=useState(''),[profileImage,setProfileImage]=useState(''),[currentPassword,setCurrentPassword]=useState(''),[changePasswordValue,setChangePasswordValue]=useState(''),[confirmChangePassword,setConfirmChangePassword]=useState('');
 const[profileMessage,setProfileMessage]=useState(''),[passwordMessage,setPasswordMessage]=useState('');
 const resetToken=new URLSearchParams(window.location.search).get('token')||'';
 const postAuthDestination=()=>{const next=new URLSearchParams(window.location.search).get('next')||'/';return next.startsWith('/')&&!next.startsWith('//')?next:'/'};
 const api=async(url,body)=>{const r=await fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Unable to complete sign in.');return d};

 useEffect(()=>{let live=true;authClient.getSession().then(({data,error})=>{if(live&&!error){setSession(data?.user?data:null);if(data?.user&&path==='/account')setMode('account')}if(live)setSessionChecked(true)}).catch(()=>{if(live)setSessionChecked(true)});return()=>{live=false}},[]);
 useEffect(()=>{if(session?.user){setProfileName(session.user.name||'');setProfileEmail(session.user.email||'');setProfileImage(session.user.image||'')}},[session?.user?.id]);
 useEffect(()=>{if(mode==='account'&&sessionChecked&&!session?.user)window.location.replace('/login')},[mode,sessionChecked,session?.user?.id]);
 useEffect(()=>{
  if(mode!=='account'||!session?.user)return;
  let live=true;
  (async()=>{setOrdersLoading(true);setOrdersError('');try{
   const{data,error}=await authClient.token();
   if(error||!data?.token)throw new Error(error?.message||'Could not verify your customer session. Sign in again.');
   const response=await fetch('/api/orders?resource=account',{headers:{Authorization:'Bearer '+data.token}});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||'Unable to load account history.');
   if(live){setOrders(Array.isArray(result.orders)?result.orders:[]);setRequests(Array.isArray(result.requests)?result.requests:[]);}
  }catch(error){if(live)setOrdersError(error.message||'Account history is unavailable.')}finally{if(live)setOrdersLoading(false)}})();
  return()=>{live=false};
 },[mode,session?.user?.id]);

 useEffect(()=>{if(mode!=='account'||!session?.user)return;let live=true;(async()=>{setFavoritesLoading(true);setFavoritesError('');try{const{data,error}=await authClient.token();if(error||!data?.token)throw new Error(error?.message||'Please sign in again to load saved favourites.');const response=await fetch('/api/favorites',{headers:{Authorization:'Bearer '+data.token}});const result=await response.json();if(!response.ok)throw new Error(result.error||'Unable to load saved favourites.');if(live)setFavorites(Array.isArray(result.favorites)?result.favorites:[])}catch(error){if(live)setFavoritesError(error.message||'Saved favourites are unavailable.')}finally{if(live)setFavoritesLoading(false)}})();return()=>{live=false}},[mode,session?.user?.id]);
 useEffect(()=>{if(mode!=='account'||!session?.user)return;let live=true;(async()=>{setMyReviewsLoading(true);setMyReviewsError('');try{const{data,error}=await authClient.token();if(error||!data?.token)throw new Error(error?.message||'Please sign in again to load your reviews.');const response=await fetch('/api/reviews?mine=1',{headers:{Authorization:'Bearer '+data.token}});const result=await response.json();if(!response.ok)throw new Error(result.error||'Unable to load your reviews.');if(live)setMyReviews(Array.isArray(result.reviews)?result.reviews:[])}catch(error){if(live)setMyReviewsError(error.message||'Your reviews are unavailable.')}finally{if(live)setMyReviewsLoading(false)}})();return()=>{live=false}},[mode,session?.user?.id]);
 useEffect(()=>{if(mode!=='account'||!session?.user)return;let live=true;(async()=>{setMessageThreadsLoading(true);setMessageThreadsError('');try{const{data,error}=await authClient.token();if(error||!data?.token)throw new Error(error?.message||'Please sign in again to load messages.');const response=await fetch('/api/messages',{headers:{Authorization:'Bearer '+data.token}});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Unable to load seller conversations.');if(live)setMessageThreads(Array.isArray(result.conversations)?result.conversations:[])}catch(error){if(live)setMessageThreadsError(error.message||'Messages are unavailable.')}finally{if(live)setMessageThreadsLoading(false)}})();return()=>{live=false}},[mode,session?.user?.id]);
 const openCustomerMessage=async thread=>{setActiveMessage(thread);setMessageHistory([]);setMessageThreadsError('');try{const{data,error}=await authClient.token();if(error||!data?.token)throw new Error(error?.message||'Please sign in again.');const response=await fetch('/api/messages?conversation_id='+encodeURIComponent(thread.id),{headers:{Authorization:'Bearer '+data.token}});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Unable to open this conversation.');setActiveMessage(result.conversation);setMessageHistory(result.messages||[]);setMessageThreads(current=>current.map(item=>item.id===thread.id?{...item,unread_count:0}:item))}catch(error){setMessageThreadsError(error.message||'Unable to open this conversation.')}};
 const sendCustomerReply=async e=>{e.preventDefault();if(!activeMessage?.id||!messageDraft.trim())return;setMessageBusy(true);setMessageThreadsError('');try{const{data,error}=await authClient.token();if(error||!data?.token)throw new Error(error?.message||'Please sign in again.');const response=await fetch('/api/messages',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.token},body:JSON.stringify({conversation_id:activeMessage.id,message:messageDraft})});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Could not send your message.');setMessageDraft('');await openCustomerMessage({...activeMessage,id:result.conversation_id||activeMessage.id});const list=await fetch('/api/messages',{headers:{Authorization:'Bearer '+data.token}});const payload=await list.json().catch(()=>({}));if(list.ok)setMessageThreads(payload.conversations||[])}catch(error){setMessageThreadsError(error.message||'Could not send your message.')}finally{setMessageBusy(false)}};
 const customerMessageAction=async(action,thread,reason='')=>{if(!thread?.id)return;if(action==='escalate'&&reason.trim().length<8){setMessageThreadsError('Please provide at least 8 characters so support understands the issue.');return;}setMessageActionBusy(true);setMessageThreadsError('');try{const{data,error}=await authClient.token();if(error||!data?.token)throw new Error(error?.message||'Please sign in again.');const response=await fetch('/api/messages',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.token},body:JSON.stringify({action,conversation_id:thread.id,reason})});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Could not update this conversation.');setActiveMessage(current=>current?.id===thread.id?{...current,...result.conversation}:current);setMessageThreads(current=>current.map(item=>item.id===thread.id?{...item,...result.conversation}:item));setMessageThreadsError(result.message||'Conversation updated.');return true}catch(error){setMessageThreadsError(error.message||'Could not update this conversation.');return false}finally{setMessageActionBusy(false)}};
 const removeFavorite=async favorite=>{if(!favorite?.id||favoriteRemoveBusy)return;setFavoriteRemoveBusy(String(favorite.id));setFavoritesError('');try{const{data,error}=await authClient.token();if(error||!data?.token)throw new Error(error?.message||'Please sign in again.');const response=await fetch('/api/favorites',{method:'DELETE',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.token},body:JSON.stringify({product_id:favorite.id})});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Could not remove this favourite.');setFavorites(current=>current.filter(item=>Number(item.id)!==Number(favorite.id)))}catch(error){setFavoritesError(error.message||'Could not remove this favourite.')}finally{setFavoriteRemoveBusy('')}};
 const customerSubmit=async e=>{e.preventDefault();setBusy(true);setMessage('');try{
  if(mode==='register'){
   const{data,error}=await authClient.signUp.email({email:email.trim().toLowerCase(),password,name:name.trim()});
   if(error)throw new Error(error.message||'Registration failed.');
   const{data:sessionData}=await authClient.getSession();
   if(sessionData?.user){setSession(sessionData);window.location.href=postAuthDestination();return;}
   setMode('login');setPassword('');
   setMessage('Your account has been created. If email verification is required, check your inbox and verify your address before signing in.');
   return;
  }
  const ownerResponse=await fetch('/api/admin/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.trim().toLowerCase(),password})});
  if(ownerResponse.ok){window.location.href='/admin';return;}
  if(ownerResponse.status!==401){const ownerError=await ownerResponse.json().catch(()=>({}));throw new Error(ownerError.error||'Unable to verify sign-in. Please try again.')}
  const{data,error}=await authClient.signIn.email({email:email.trim().toLowerCase(),password});
  if(error)throw new Error(error.message||'Sign in failed.');
  const hasNext=Boolean(new URLSearchParams(window.location.search).get('next'));
  if(!hasNext){try{const{data:tokenData}=await authClient.token();if(tokenData?.token){const sellerResponse=await fetch('/api/sellers',{headers:{Authorization:'Bearer '+tokenData.token},cache:'no-store'});const sellerResult=await sellerResponse.json().catch(()=>({}));if(sellerResponse.ok&&sellerResult.seller){window.location.href='/seller.html';return;}}}catch{}}
  setSession(data?.user?{user:data.user}:null);window.location.href=postAuthDestination();
 }catch(error){setMessage(error.message||'Authentication failed.')}finally{setBusy(false)}};

 const requestPasswordReset=async e=>{e.preventDefault();setBusy(true);setMessage('');try{
  const{error}=await authClient.requestPasswordReset({email:email.trim().toLowerCase(),redirectTo:window.location.origin+'/reset-password'});
  if(error)throw new Error(error.message||'Could not send the password reset email.');
  setMessage('If an account exists for that email, a password reset link has been sent. Check your inbox.');
 }catch(error){setMessage(error.message||'Password reset could not be requested.')}finally{setBusy(false)}};

 const completePasswordReset=async e=>{e.preventDefault();setBusy(true);setMessage('');try{
  if(newPassword.length<8)throw new Error('Use at least 8 characters for your new password.');
  if(newPassword!==confirmPassword)throw new Error('The passwords do not match.');
  const{error}=await authClient.resetPassword({newPassword,token:resetToken});
  if(error)throw new Error(error.message||'The reset link may have expired. Request a new one.');
  setMessage('Your password has been changed. You can now sign in.');window.location.href='/login';
 }catch(error){setMessage(error.message||'Password reset failed.')}finally{setBusy(false)}};

 const saveProfile=async e=>{e.preventDefault();setBusy(true);setProfileMessage('');try{
  const cleanName=profileName.trim();
  if(cleanName.length<2)throw new Error('Enter your full name.');
  const{error:updateError}=await authClient.updateUser({name:cleanName,image:profileImage||null});
  if(updateError)throw new Error(updateError.message||'Could not update your name.');
  setProfileMessage('Your account details have been updated.');
  const{data}=await authClient.getSession();if(data?.user)setSession(data);
 }catch(error){setProfileMessage(error.message||'Could not update account details.')}finally{setBusy(false)}};

 const updatePassword=async e=>{e.preventDefault();setBusy(true);setPasswordMessage('');try{
  if(changePasswordValue.length<8)throw new Error('Use at least 8 characters for your new password.');
  if(changePasswordValue!==confirmChangePassword)throw new Error('The new passwords do not match.');
  const{error}=await authClient.changePassword({currentPassword,newPassword:changePasswordValue,revokeOtherSessions:true});
  if(error)throw new Error(error.message||'Could not change your password. Check your current password.');
  setCurrentPassword('');setChangePasswordValue('');setConfirmChangePassword('');
  setPasswordMessage('Your password has been changed successfully.');
 }catch(error){setPasswordMessage(error.message||'Password change failed.')}finally{setBusy(false)}};

 const receiptHtml=order=>{
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const money=value=>'KSh '+Number(value||0).toLocaleString('en-KE');
  const date=value=>value?new Date(value).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'}):'—';
  const rows=(order.items||[]).map(item=>'<tr><td>'+esc(item.name)+' <small>· '+esc(item.marketplaceListing?'Independent seller: '+(item.sellerName||'Seller'):'Official ShoeShop store')+'</small>'+(item.size?' <small>· Size '+esc(item.size)+'</small>':'')+(item.color?' <small>· '+esc(item.color)+'</small>':'')+'</td><td>'+Number(item.quantity||0)+'</td><td>'+money(item.unitPrice)+'</td><td>'+money(item.lineTotal??Number(item.quantity||0)*Number(item.unitPrice||0))+'</td></tr>').join('');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Receipt '+esc(order.order_number)+'</title><style>*{box-sizing:border-box}body{font:14px Arial,sans-serif;color:#24251f;margin:0;padding:28px;background:#fff}.receipt{max-width:760px;margin:auto}.top{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #24251f;padding-bottom:18px}.brand{font-size:24px;letter-spacing:3px;font-weight:700}.muted,small{color:#777}.label{font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#777}.meta{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:22px 0}.meta div{padding:12px;background:#f7f6f2}.meta b{display:block;margin-top:5px}table{width:100%;border-collapse:collapse;margin:20px 0}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid #ddd}th{font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#777}td:nth-child(n+2),th:nth-child(n+2){text-align:right}.total{margin-left:auto;max-width:300px;border-top:2px solid #24251f;padding-top:14px;display:flex;justify-content:space-between;font-size:18px;font-weight:700}.foot{border-top:1px solid #ddd;margin-top:30px;padding-top:16px;color:#777;font-size:12px}.actions{display:flex;gap:10px;margin:22px auto;max-width:760px}.actions button{padding:11px 18px;border:0;background:#24251f;color:white;border-radius:4px}@media print{body{padding:0}.actions{display:none}.receipt{max-width:none}.meta div{background:#f7f6f2!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}}@media(max-width:560px){body{padding:16px}.top{flex-direction:column}.meta{grid-template-columns:1fr}th,td{padding:9px 4px;font-size:12px}}</style></head><body><main class="receipt"><header class="top"><div><div class="brand">SHOESHOP</div><p class="muted">Customer order receipt</p></div><div style="text-align:right"><div class="label">Receipt</div><h2>'+esc(order.order_number)+'</h2></div></header><section class="meta"><div><span class="label">Customer</span><b>'+esc(session?.user?.name||session?.user?.user_metadata?.full_name||'Customer')+'</b><span>'+esc(session?.user?.email||'')+'</span></div><div><span class="label">Order date</span><b>'+esc(date(order.created_at))+'</b><span class="muted">Order status: '+esc(statusLabel(order.status))+'</span></div><div><span class="label">Payment method</span><b>'+esc(order.payment_method||'Not specified')+'</b></div><div><span class="label">Payment status</span><b>'+esc(statusLabel(order.payment_status))+'</b></div></section><table><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>'+rows+'</tbody></table><div class="total"><span>Order total</span><span>'+money(order.subtotal_kes)+'</span></div><footer class="foot">Thank you for shopping with Shoeshop. Keep this receipt for your records. This receipt reflects the order details recorded by the shop at the time of purchase.</footer></main><div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div></body></html>';
 };
 const downloadReceipt=order=>{
  const blob=new Blob([receiptHtml(order)],{type:'text/html;charset=utf-8'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download='Shoeshop-receipt-'+String(order.order_number||'order').replace(/[^a-z0-9_-]/gi,'-')+'.html';
  document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const printReceipt=order=>{
  const popup=window.open('','_blank');
  if(!popup){setReorderMessage('Allow pop-ups for Shoeshop to open the print-friendly receipt, or use Download receipt.');return}
  popup.document.open();popup.document.write(receiptHtml(order));popup.document.close();
  popup.focus();setTimeout(()=>popup.print(),350);
 };
 const cancelAccountOrder=async order=>{if(!order?.id||['cancelled','completed'].includes(String(order.status||'').toLowerCase())||orderCancelBusy)return;if(String(order.payment_status||'').toLowerCase()==='paid'){setReorderMessage('This order has been paid. Please contact Shoeshop to arrange a refund before cancellation.');return}if(!window.confirm('Cancel order '+order.order_number+'? This cannot be undone. Reserved stock will be restored once.'))return;setOrderCancelBusy(order.order_number);setReorderMessage('');try{const{data,error}=await authClient.token();if(error||!data?.token)throw new Error(error?.message||'Please sign in again to cancel this order.');const response=await fetch('/api/orders?resource=account',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.token},body:JSON.stringify({action:'cancel',order_id:order.id})});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Unable to cancel this order.');setOrders(current=>current.map(item=>item.id===order.id?{...item,status:'cancelled',status_history:[...(item.status_history||[]),{status:'cancelled',changed_at:new Date().toISOString()}]}:item));setReorderMessage('Order '+order.order_number+' has been cancelled.');}catch(error){setReorderMessage(error.message||'Unable to cancel this order.')}finally{setOrderCancelBusy('')}};
 const reorderOrder=async order=>{
  if(!order?.items?.length||reorderBusy)return;
  setReorderBusy(order.order_number);setReorderMessage('');
  try{
   const response=await fetch('/api/products',{cache:'no-store'});
   const payload=await response.json();
   if(!response.ok||!Array.isArray(payload.products))throw new Error(payload.error||'The current catalogue is unavailable. Please try again.');
   const current=payload.products,cartItems=[],unavailable=[];
   for(const old of order.items){
    const product=current.find(p=>p.slug===old.slug||p.name===old.name);
    if(!product){unavailable.push(old.name);continue}
    const variant=product.variants?.find(v=>String(v.size)===String(old.size||'')&&String(v.color)===String(old.color||''));
    const stock=product.variants?.length?Number(variant?.stock_quantity||0):Number(product.stock_quantity??10);
    if((product.variants?.length&&!variant)||stock<=0){unavailable.push(old.name);continue}
    const quantity=Math.max(1,Math.min(10,Number(old.quantity)||1,stock));
    cartItems.push({slug:product.slug,quantity,size:old.size||'',color:old.color||'',product:{
     id:product.id,slug:product.slug,name:product.name,category:product.category,
     price:Number(product.price_kes),tag:product.tag,tone:product.tone,desc:product.description||'',
     image_url:product.image_url,stock_quantity:product.stock_quantity,variants:product.variants||[]
    }});
   }
   if(!cartItems.length)throw new Error('None of the items in this order are currently available. Browse the shop for alternatives.');
   localStorage.setItem('shoeshop_cart',JSON.stringify(cartItems));
   const note=unavailable.length?' Some unavailable items were left out: '+unavailable.join(', ')+'.':'';
   setReorderMessage('Your bag has been rebuilt using today’s catalogue prices and available stock.'+note+' Opening the shop…');
   window.location.href='/?reorder=1#shop';
  }catch(error){setReorderMessage(error.message||'Could not reorder this purchase.')}
  finally{setReorderBusy('')}
 };
 const ownerSubmit=async e=>{e.preventDefault();setBusy(true);setMessage('');try{await api('/api/admin/login',{email:email.trim().toLowerCase(),password});window.location.href='/admin'}catch(error){setMessage(error.message)}finally{setBusy(false)}};
 const signOut=async()=>{setBusy(true);try{await authClient.signOut();setSession(null);window.location.href='/'}catch(error){setMessage(error.message||'Could not sign out.')}finally{setBusy(false)}};

 if(mode==='forgot')return <main className="auth-page"><section className="auth-card"><a href="/login" className="admin-back"><ArrowLeft size={16}/> Back to sign in</a><span className="admin-mark">SHOESHOP / ACCOUNT RECOVERY</span><h1>Reset your password.</h1><p>Enter the email address linked to your customer account. We’ll send a secure reset link if an account matches.</p><form className="auth-form" onSubmit={requestPasswordReset}><label>Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><button className="admin-primary" disabled={busy}>{busy?'Sending…':'Send reset link'} <ArrowRight size={15}/></button></form>{message&&<p className="admin-alert" role="alert">{message}</p>}</section></main>;

 if(mode==='reset')return <main className="auth-page"><section className="auth-card"><a href="/login" className="admin-back"><ArrowLeft size={16}/> Back to sign in</a><span className="admin-mark">SHOESHOP / ACCOUNT RECOVERY</span><h1>Choose a new password.</h1>{!resetToken?<p>This reset link is incomplete or expired. Request a new one from the sign-in page.</p>:<form className="auth-form" onSubmit={completePasswordReset}><label>New password<div className="auth-password-field"><input required type={showResetPassword?'text':'password'} minLength="8" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="At least 8 characters"/><button type="button" className="auth-password-toggle" onClick={()=>setShowResetPassword(v=>!v)} aria-label={showResetPassword?'Hide password':'Show password'} aria-pressed={showResetPassword}>{showResetPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label><label>Confirm new password<div className="auth-password-field"><input required type={showConfirmResetPassword?'text':'password'} minLength="8" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter it again"/><button type="button" className="auth-password-toggle" onClick={()=>setShowConfirmResetPassword(v=>!v)} aria-label={showConfirmResetPassword?'Hide password':'Show password'} aria-pressed={showConfirmResetPassword}>{showConfirmResetPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label><button className="admin-primary" disabled={busy}>{busy?'Updating…':'Update password'} <ShieldCheck size={15}/></button></form>}{message&&<p className="admin-alert" role="alert">{message}</p>}</section></main>;

 if(mode==='account'){
  if(!sessionChecked)return <main className="auth-page"><section className="auth-card"><h1>Loading account…</h1><p>Checking your secure sign-in session.</p></section></main>;
  if(!session?.user)return <main className="auth-page"><section className="auth-card"><h1>Returning to sign in…</h1><p>Your customer session is no longer active. Please sign in again to view account information.</p></section></main>;
  return <main className="auth-page"><section className="auth-card"><a href="/" className="admin-back"><ArrowLeft size={16}/> Back to shop</a>
   <span className="admin-mark" id="customer-overview">SHOESHOP / CUSTOMER ACCOUNT</span><div className="auth-icon"><UserRound/></div>
   <h1>Welcome{session.user.name?' back, '+session.user.name.split(' ')[0]:''}.</h1><p>You are signed in as <b>{session.user.email}</b>.</p>
   <div className="auth-account-actions"><a className="admin-primary" href="/">Continue shopping <ArrowRight size={15}/></a><button className="admin-secondary" onClick={signOut} disabled={busy}><LogOut size={15}/> Sign out</button></div>
   <section className="customer-dashboard-overview" aria-label="Account overview">
    <div className="customer-dashboard-welcome"><div><span>YOUR SHOESHOP SPACE</span><h2>Your account, all in one place.</h2><p>Keep track of purchases, conversations and the pairs you love.</p></div><a href="/#shop">Explore footwear <ArrowRight size={15}/></a></div>
    <div className="customer-dashboard-stats">
     <a href="#customer-orders"><strong>{orders.length}</strong><span>Total orders</span></a>
     <a href="#customer-messages"><strong>{messageThreads.length}</strong><span>Seller conversations</span></a>
     <a href="#customer-messages"><strong>{messageThreads.reduce((total,thread)=>total+Number(thread.unread_count||0),0)}</strong><span>Unread messages</span></a>
     <a href="#saved-favourites"><strong>{favorites.length}</strong><span>Saved items</span></a>
     <a href="#customer-reviews"><strong>{myReviews.length}</strong><span>Product reviews</span></a>
    </div>
    <nav className="customer-dashboard-nav" aria-label="Account sections">
     <a href="#customer-overview" className="active">Overview</a><a href="#customer-profile">My profile</a><a href="#customer-orders">My orders</a><a href="#saved-favourites">Saved items</a><a href="#customer-messages">Messages{messageThreads.some(t=>Number(t.unread_count)>0)?' · New':''}</a><a href="#customer-reviews">My reviews</a><a href="#customer-requests">Workshop requests</a><a href="#customer-security">Security</a>
    </nav>
   </section>
   <div className="account-orders account-settings" id="customer-profile">
    <div className="account-orders-head"><h2>Account details</h2><span>Personal information</span></div>
    <form className="auth-form" onSubmit={saveProfile}>
     <div className="account-avatar-editor">{profileImage?<img src={profileImage} alt="Your profile" className="account-avatar-preview"/>:<div className="account-avatar-placeholder"><UserRound size={28}/></div>}<label>Profile photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Choose a PNG, JPG or WebP image under 5 MB.');const url=URL.createObjectURL(file);const img=new Image();img.src=url;await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject});const scale=Math.min(1,600/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.78));if(!blob||blob.size>180*1024)throw new Error('Please choose a simpler image under 180 KB after compression.');const reader=new FileReader();reader.onload=()=>setProfileImage(String(reader.result||''));reader.readAsDataURL(blob)}catch(error){setProfileMessage(error.message||'Could not read that image.')}e.target.value=''}}/></label></div>
     <label>Full name<input required minLength="2" autoComplete="name" value={profileName} onChange={e=>setProfileName(e.target.value)} placeholder="Your full name"/></label>
     <label>Account email<input type="email" value={session.user.email||''} readOnly aria-readonly="true"/></label>
     <small>Your email is your sign-in identity. Contact the shop owner if it needs correcting.</small>
     <button className="admin-primary" disabled={busy}>{busy?'Saving…':'Save account details'} <ShieldCheck size={15}/></button>
    </form>
    {profileMessage&&<p className="admin-alert" role="status">{profileMessage}</p>}
   </div>
   <div className="account-orders account-settings" id="customer-security">
    <div className="account-orders-head"><h2>Change password</h2><span>Secure your account</span></div>
    <form className="auth-form" onSubmit={updatePassword}>
     <label>Current password<div className="auth-password-field"><input required type={showCurrentPassword?'text':'password'} autoComplete="current-password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} placeholder="Enter current password"/><button type="button" className="auth-password-toggle" onClick={()=>setShowCurrentPassword(v=>!v)} aria-label={showCurrentPassword?'Hide password':'Show password'} aria-pressed={showCurrentPassword}>{showCurrentPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
     <label>New password<div className="auth-password-field"><input required type={showNewPassword?'text':'password'} minLength="8" autoComplete="new-password" value={changePasswordValue} onChange={e=>setChangePasswordValue(e.target.value)} placeholder="At least 8 characters"/><button type="button" className="auth-password-toggle" onClick={()=>setShowNewPassword(v=>!v)} aria-label={showNewPassword?'Hide password':'Show password'} aria-pressed={showNewPassword}>{showNewPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
     <label>Confirm new password<div className="auth-password-field"><input required type={showConfirmChangePassword?'text':'password'} minLength="8" autoComplete="new-password" value={confirmChangePassword} onChange={e=>setConfirmChangePassword(e.target.value)} placeholder="Enter the new password again"/><button type="button" className="auth-password-toggle" onClick={()=>setShowConfirmChangePassword(v=>!v)} aria-label={showConfirmChangePassword?'Hide password':'Show password'} aria-pressed={showConfirmChangePassword}>{showConfirmChangePassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
     <button className="admin-primary" disabled={busy}>{busy?'Updating…':'Change password'} <ShieldCheck size={15}/></button>
    </form>
    {passwordMessage&&<p className="admin-alert" role="status">{passwordMessage}</p>}
   </div>
   <div className="account-orders account-saved-favourites" id="saved-favourites">
    <div className="account-orders-head"><div className="account-orders-title"><h2><Heart size={17}/> Saved favourites</h2><span>{favorites.length} {favorites.length===1?'product':'products'}</span></div><a className="admin-secondary account-track-link" href="/#shop">Browse the shop <ArrowRight size={14}/></a></div>
    <p>Products you save while browsing are kept here in your customer account.</p>
    {favoritesError&&<p className="admin-alert" role="alert">{favoritesError}</p>}
    {favoritesLoading?<p role="status">Loading your saved favourites…</p>:favorites.length===0?<p>You have not saved any products yet. Browse the shop and tap the heart on a product you like.</p>:<div className="account-favorites-grid">{favorites.map(favorite=><article className="account-favorite-card" key={favorite.id}>
      <img src={favorite.image_url||'/images/raba.jpeg'} alt={favorite.name} loading="lazy" onError={e=>{e.currentTarget.onerror=null;e.currentTarget.src='/images/raba.jpeg'}}/>
      <h3>{favorite.name}</h3><p>{favorite.category||'Footwear'} · KSh {Number(favorite.price_kes||0).toLocaleString('en-KE')}</p>
      {!favorite.active&&<span className="account-favorite-unavailable">Currently unavailable</span>}
      <div className="account-favorite-actions"><a href={'/product/'+encodeURIComponent(favorite.slug)}>View in shop <ArrowRight size={13}/></a><button type="button" onClick={()=>removeFavorite(favorite)} disabled={Boolean(favoriteRemoveBusy)}>{favoriteRemoveBusy===String(favorite.id)?'Removing…':'Remove'}</button></div>
     </article>)}</div>}
   </div>
   <div className="account-orders account-customer-messages" id="customer-messages"><div className="account-orders-head"><div className="account-orders-title"><h2>Messages with sellers</h2><span>{messageThreads.length} {messageThreads.length===1?'conversation':'conversations'}</span></div></div><p>Continue conversations about sizing, colours, availability and delivery for marketplace products.</p>{messageThreadsError&&<p className="admin-alert" role="alert">{messageThreadsError}</p>}{messageThreadsLoading?<p role="status">Loading your conversations…</p>:messageThreads.length===0?<p>You have no seller conversations yet. Open an independent seller product and use “Ask the seller a question” to start one.</p>:<div className="customer-message-layout"><div className="customer-message-list">{messageThreads.map(thread=><button type="button" key={thread.id} className={'customer-message-item '+(activeMessage?.id===thread.id?'active':'')} onClick={()=>openCustomerMessage(thread)}><b>{thread.product_name}</b><span>{thread.seller_name}</span><small>{thread.last_message||'Conversation started'}</small><time>{new Date(thread.last_message_at).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'})}</time>{Number(thread.unread_count)>0&&<em>{thread.unread_count} new</em>}</button>)}</div>{activeMessage&&<div className="customer-message-detail"><h3>{activeMessage.product_name}</h3><p>Conversation with {activeMessage.seller_name} · Status: <b>{activeMessage.status||"open"}</b></p><div className="customer-message-actions">{activeMessage.status!=="escalated"&&activeMessage.status!=="closed"&&<button type="button" className="admin-secondary" disabled={messageActionBusy} onClick={()=>setShowEscalationForm(v=>!v)}>Escalate to ShoeShop support</button>}{activeMessage.status==="closed"&&<button type="button" className="admin-secondary" disabled={messageActionBusy} onClick={()=>customerMessageAction("reopen",activeMessage)}>Reopen conversation</button>}</div>{showEscalationForm&&activeMessage.status==="open"&&<form className="customer-escalation-form" onSubmit={event=>{event.preventDefault();customerMessageAction("escalate",activeMessage,escalationReason).then(ok=>{if(ok){setShowEscalationForm(false);setEscalationReason('')}})}}><label htmlFor="customer-escalation-reason">Why should ShoeShop support review this conversation?</label><textarea id="customer-escalation-reason" value={escalationReason} onChange={event=>setEscalationReason(event.target.value)} minLength={8} maxLength={500} rows={3} required placeholder="Describe the issue so our team can help…"/><div className="customer-message-actions"><button type="button" className="admin-secondary" onClick={()=>setShowEscalationForm(false)}>Cancel</button><button type="submit" className="admin-primary" disabled={messageActionBusy||escalationReason.trim().length<8}>{messageActionBusy?"Submitting…":"Submit to support"}</button></div></form>}<div className="customer-message-history">{messageHistory.map(item=><article key={item.id} className={'customer-message-bubble '+(item.sender_role==='customer'?'mine':'theirs')}><b>{item.sender_role==='customer'?'You':item.sender_role==='admin'?'ShoeShop support':activeMessage.seller_name}</b><p>{item.body}</p><small>{new Date(item.created_at).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'})}</small></article>)}</div><form onSubmit={sendCustomerReply}><textarea value={messageDraft} disabled={activeMessage.status==="closed"} onChange={event=>setMessageDraft(event.target.value)} rows={3} maxLength={2000} placeholder={activeMessage.status==="closed"?"This conversation is closed. Reopen it to reply.":"Write a message to the seller…"}/><button className="admin-primary" disabled={messageBusy||!messageDraft.trim()||activeMessage.status==="closed"}>{messageBusy?"Sending…":"Send message"} <ArrowRight size={14}/></button></form><a href={'/product/'+encodeURIComponent(activeMessage.product_slug)}>View product <ArrowRight size={13}/></a></div>}</div>}</div><div className="account-orders account-customer-reviews" id="customer-reviews"><div className="account-orders-head"><div className="account-orders-title"><h2>Your product reviews</h2><span>{myReviews.length} {myReviews.length===1?'review':'reviews'}</span></div></div><p>Track the feedback you have submitted for products you purchased. Reviews appear publicly only after approval.</p>{myReviewsError&&<p className="admin-alert" role="alert">{myReviewsError}</p>}{myReviewsLoading?<p role="status">Loading your reviews…</p>:myReviews.length===0?<p>You have not submitted a product review yet. After a paid purchase, open that product and share your experience.</p>:<div className="account-review-list">{myReviews.map(review=><article className="account-review-item" key={review.id}><div className="account-review-item-head"><div><b>{review.product_name}</b><span>{'★'.repeat(Number(review.rating))}{'☆'.repeat(5-Number(review.rating))} · Order {review.order_number}</span></div><span className={'account-review-status '+String(review.status).toLowerCase()}>{review.status==='approved'?'Published':review.status==='rejected'?'Not approved':'Awaiting review'}</span></div>{review.review_title&&<strong>{review.review_title}</strong>}<p>{review.review_body}</p>{review.moderation_note&&<small>Moderator note: {review.moderation_note}</small>}<small>Submitted {new Date(review.created_at).toLocaleDateString('en-KE',{dateStyle:'medium'})}</small><a href={'/product/'+encodeURIComponent(review.product_slug)}>View product <ArrowRight size={13}/></a></article>)}</div>}</div>
   <div className="account-orders" id="customer-orders"><div className="account-orders-head"><div className="account-orders-title"><h2>Your orders</h2><span>{orders.length} {orders.length===1?'order':'orders'}</span></div></div><div className="account-channel-summary"><span><b>{orders.filter(order=>(order.items||[]).length>0&&order.items.every(item=>!item.marketplaceListing)).length}</b> ShoeShop store</span><span><b>{orders.filter(order=>(order.items||[]).some(item=>item.marketplaceListing)&&!(order.items||[]).every(item=>item.marketplaceListing)).length}</b> Mixed baskets</span><span><b>{orders.filter(order=>(order.items||[]).length>0&&order.items.every(item=>item.marketplaceListing)).length}</b> Seller marketplace</span></div><p className="account-channel-help">Your order history keeps ShoeShop products and independent seller items clearly identified, even when they are in the same basket.</p><div className="account-order-status-summary" aria-label="Order status summary"><span><b>{orders.filter(order=>['pending','confirmed'].includes(String(order.status||'').toLowerCase())).length}</b><small>Awaiting action</small></span><span><b>{orders.filter(order=>['processing'].includes(String(order.status||'').toLowerCase())).length}</b><small>Being prepared</small></span><span><b>{orders.filter(order=>['ready'].includes(String(order.status||'').toLowerCase())).length}</b><small>Ready</small></span><span><b>{orders.filter(order=>['completed'].includes(String(order.status||'').toLowerCase())).length}</b><small>Completed</small></span></div><div className="account-order-filters" aria-label="Filter order history">{['all','pending','confirmed','processing','ready','completed','cancelled'].map(filter=><button type="button" key={filter} className={orderFilter===filter?'active':''} aria-pressed={orderFilter===filter} onClick={()=>setOrderFilter(filter)}>{filter==='all'?'All':statusLabel(filter)}</button>)}</div>{reorderMessage&&<p className="admin-alert" role="status">{reorderMessage}</p>}
    {ordersLoading?<p role="status" aria-live="polite">Loading your order history…</p>:ordersError?<div className="account-load-error"><p className="admin-alert" role="alert">{ordersError}</p><button type="button" className="admin-secondary account-retry" onClick={()=>setOrdersReload(value=>value+1)} disabled={ordersLoading}>Try again</button></div>:orders.length===0?<p role="status">You haven't placed an order while signed in yet. Your future purchases will appear here.</p>:orders.filter(order=>orderFilter==='all'||String(order.status||'').toLowerCase()===orderFilter).length===0?<p role="status">No orders match this filter.</p>:orders.filter(order=>orderFilter==='all'||String(order.status||'').toLowerCase()===orderFilter).map(order=><article className="account-order" key={order.order_number}>
     <div className="account-order-top"><b>{order.order_number}</b><div className="account-order-badges"><span className={'account-channel-badge '+((order.items||[]).some(item=>item.marketplaceListing)?'marketplace':'official')}>{(order.items||[]).some(item=>item.marketplaceListing)?((order.items||[]).every(item=>item.marketplaceListing)?'Independent seller order':'Mixed basket'):'Official ShoeShop order'}</span><span className={'tracking-status '+order.status}>{statusLabel(order.status)}</span></div></div>
     <div className="account-order-items">{(order.items||[]).map((item,i)=><p key={i}><span>{item.quantity} × {item.name}{item.size?' · EU '+item.size:''}{item.color?' · '+item.color:''}</span><small className={'account-line-owner '+(item.marketplaceListing?'marketplace':'official')}>{item.marketplaceListing?'Sold by '+(item.sellerName||'independent seller'):'Official ShoeShop product'}</small>{item.marketplaceListing&&<><small className="account-seller-order-state">Seller fulfilment: <b>{sellerFulfilmentLabel(item.sellerFulfilmentStatus)}</b> · Payment to seller: <b>{statusLabel(item.sellerPaymentStatus||'pending')}</b></small>{(item.sellerStatusHistory||[]).length>0&&<small className="account-seller-order-history">{item.sellerStatusHistory.map((event,index)=><span key={index}>{sellerFulfilmentLabel(event.status)} · {new Date(event.changedAt).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'})}</span>)}</small>}{item.deliveryMethod&&<small className="account-seller-order-history"><b>Delivery:</b> {item.deliveryMethod==='collection'?'Customer collection':item.deliveryMethod==='courier'?'Courier delivery':'Seller-arranged delivery'}{Number(item.deliveryFeeKes)>0?' · KSh '+Number(item.deliveryFeeKes).toLocaleString('en-KE'):''}{item.deliveryArea?' · '+item.deliveryArea:''}{item.courierName?' · '+item.courierName:''}{item.trackingReference?' · Tracking '+item.trackingReference:''}{item.deliveryNote?' · '+item.deliveryNote:''}{item.collectionInstructions?' · '+item.collectionInstructions:''}</small>}</>}</p>)}</div>
     {order.status==='cancelled'?<div className="account-order-cancelled"><b>This order was cancelled.</b><span>{orderStatusHelp(order.status)}</span></div>:<><div className="account-order-progress" aria-label="Order progress">{ORDER_STAGES.map((stage,index)=>{const current=ORDER_STAGES.findIndex(item=>item.status===order.status);const done=current>=0&&index<current;const active=index===current;return <div className={'account-order-progress-step'+(done?' done':'')+(active?' active':'')} key={stage.status} aria-current={active?'step':undefined}><span>{done?'✓':index+1}</span><small>{stage.label}</small></div>})}</div><p className="account-order-status-help" role="status">{orderStatusHelp(order.status)}</p></>}
     <div className="account-order-payment"><span>Payment: <b className={'account-payment-label '+String(order.payment_status||'').toLowerCase()}>{statusLabel(order.payment_status)}</b></span><small>{paymentStatusHelp(order.payment_status)}</small></div>
     {(order.status_history||[]).length>0&&<div className="account-order-history"><b>Order updates</b>{order.status_history.map((event,i)=><p key={i}><span>{statusLabel(event.status)}</span><small>{new Date(event.changed_at).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'})}</small></p>)}</div>}
     <div className="account-order-foot"><b>KSh {Number(order.subtotal_kes).toLocaleString('en-KE')}</b><span>{new Date(order.created_at).toLocaleDateString('en-KE',{dateStyle:'medium'})}</span>{!['cancelled','completed'].includes(String(order.status||'').toLowerCase())&&<button type="button" className="admin-secondary account-track-link" onClick={()=>cancelAccountOrder(order)} disabled={Boolean(orderCancelBusy)}>{orderCancelBusy===order.order_number?'Cancelling…':'Cancel order'}</button>}<button type="button" className="admin-secondary account-track-link" onClick={()=>reorderOrder(order)} disabled={Boolean(reorderBusy)}>{reorderBusy===order.order_number?'Preparing bag…':'Reorder'} <ArrowRight size={14}/></button><a className="admin-secondary account-track-link" href={'/?order='+encodeURIComponent(order.order_number)+'#track-order'}>Track order <ArrowRight size={14}/></a><button type="button" className="admin-secondary account-track-link" onClick={()=>printReceipt(order)}>Print receipt</button><button type="button" className="admin-secondary account-track-link" onClick={()=>downloadReceipt(order)}>Download receipt</button></div>
    </article>)}
   </div>
   {reorderMessage&&<p className="admin-alert" role="status" aria-live="polite">{reorderMessage}</p>}
   <div className="account-orders account-service-requests" id="customer-requests"><div className="account-orders-head"><div className="account-orders-title"><h2>Your workshop requests</h2><span>{requests.length} {requests.length===1?'request':'requests'}</span></div></div>
    {ordersLoading?<p role="status" aria-live="polite">Loading your workshop requests…</p>:ordersError?null:requests.length===0?<p>Your signed-in repair and custom-shoe requests will appear here.</p>:requests.map(request=><article className="account-order account-request-card" key={request.request_number}>
     <div className="account-order-top"><b>{request.request_number}</b><span className={'tracking-status '+String(request.status||'new').toLowerCase()}>{statusLabel(request.status||'new')}</span></div>
     <p className="account-request-kind">{request.request_type==='repair'?'Repair request':'Custom shoe request'} · {request.service_type||request.shoe_style||'Workshop enquiry'}{request.shoe_size?' · Size '+request.shoe_size:''}</p>
     <p className="account-request-status-help" role="status">{requestStatusHelp(request.status)}</p>
     {request.quote_amount_kes!=null&&<section className="account-request-quote" aria-label="Quotation details">
      <div className="account-request-quote-head"><span>Workshop quotation</span><b>KSh {Number(request.quote_amount_kes).toLocaleString('en-KE')}</b></div>
      <span className={'account-request-decision '+String(request.customer_decision||'pending').toLowerCase()}>{decisionLabel(request.customer_decision)}</span>
      <p>{decisionHelp(request.customer_decision)}</p>
      {request.quote_note&&<div className="account-request-quote-note"><b>Workshop notes</b><span>{request.quote_note}</span></div>}
     </section>}
     {(request.status_history||[]).length>0&&<div className="account-order-history"><b>Workshop updates</b>{request.status_history.map((event,i)=><p key={i}><span>{statusLabel(event.status)}</span><small>{new Date(event.changed_at).toLocaleString('en-KE',{dateStyle:'medium',timeStyle:'short'})}</small></p>)}</div>}
     <div className="account-order-foot"><span>Submitted {new Date(request.created_at).toLocaleDateString('en-KE',{dateStyle:'medium'})}</span><a className="admin-secondary account-track-link" href={'/?request='+encodeURIComponent(request.request_number)+'#service-quote'}>Review request <ArrowRight size={14}/></a></div>
    </article>)}
   </div>
   <small>Only requests submitted while signed in are linked to this account. Guest requests remain available through reference and phone tracking.</small>
  </section></main>;
 }

 return <main className="auth-page"><section className="auth-card"><a href="/" className="admin-back"><ArrowLeft size={16}/> Back to shop</a>
  <span className="admin-mark">SHOESHOP / SECURE ACCESS</span>
  <h1>{role==='owner'?'Workshop access':mode==='register'?'Create your account':'Welcome back.'}</h1>
  <p>{role==='owner'?'Sign in as the shop owner to manage products, orders and workshop requests.':'Customers and the shop owner can sign in here. Create an account to shop with Shoeshop.'}</p>
  {role==='customer'?<><div className="auth-mode-tabs"><button className={mode==='login'?'active':''} onClick={()=>{setMode('login');setMessage('')}}>Sign in</button><button className={mode==='register'?'active':''} onClick={()=>{setMode('register');setMessage('')}}>Create account</button></div>
   <form className="auth-form" onSubmit={customerSubmit}>
    {mode==='register'&&<label>Full name<input required minLength="2" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>}
    <label>Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
    <label>Password<div className="auth-password-field"><input required type={showPassword?'text':'password'} minLength="8" autoComplete={mode==='register'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/><button type="button" className="auth-password-toggle" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
    <button className="admin-primary" disabled={busy}>{busy?'Please wait…':mode==='register'?'Create customer account':'Sign in'} <ArrowRight size={15}/></button>
   </form>
   {mode==='login'&&<p className="auth-recovery-link"><a href="/forgot-password">Forgot your password?</a></p>}
  </>:<form className="auth-form" onSubmit={ownerSubmit}>
   <label>Administrator email<input required type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="admin@example.com"/></label>
   <label>Administrator password<div className="auth-password-field"><input required type={showPassword?'text':'password'} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter administrator password"/><button type="button" className="auth-password-toggle" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
   <button className="admin-primary" disabled={busy}>{busy?'Signing in…':'Open administration'} <ShieldCheck size={15}/></button>
   <small>Owner access is verified securely by the server. Customer accounts cannot access administration.</small>
  </form>}
  {message&&<p className="admin-alert" role="alert">{message}</p>}<p className="auth-footnote">Secure customer and owner access · Shoeshop</p>
 </section></main>;
}
createRoot(document.getElementById('root')).render(<AuthPage/>);
