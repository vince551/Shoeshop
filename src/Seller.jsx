import React,{useEffect,useMemo,useState} from 'react';
import SellerAnalytics from './SellerAnalytics.jsx';
import{createRoot}from'react-dom/client';
import{authClient}from'./authClient.js';
import{Store,Check,PackagePlus,Wallet,ShieldCheck,LogOut,PlusCircle,AlertCircle,CheckCircle2,Bell,CheckCheck,Menu,X,LayoutDashboard,Eye,EyeOff,ArrowRight}from'lucide-react';
import'./styles.css';
import VariantBuilder from './VariantBuilder.jsx';


const TERMS_VERSION='2026-12-31-v2';
const money=n=>'KSh '+Number(n||0).toLocaleString('en-KE');
const productCsvCell=value=>{let text=String(value??'');if(/^\s*[=+\-@]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"'};
const downloadProductCsv=(filename,rows)=>{const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(productCsvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)};
const localDateTime=value=>{if(!value)return '';const date=new Date(value);return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)};

const terms='I understand that ShoeShop is a marketplace and that my seller account requires administrator approval; products published under an active subscription do not need separate product-by-product approval; listing packages and subscriptions are paid to ShoeShop; customers pay me directly for my products using the M-Pesa number I provide; ShoeShop does not collect, hold or deduct any percentage from my product-sale payments; I am responsible for accurate listings, stock, customer fulfilment and lawful products; the administrator may reject or suspend listings or accounts for policy violations.';
function SellerReviews({tab,data,api,refresh,busy,setBusy,setNotice,setError}) {
 const [responses,setResponses]=useState({});
 if(tab!=='reviews')return null;
 return <section className="seller-panel"><h3>Customer reviews</h3><p className="seller-muted">Respond professionally to approved reviews on your own products. Your reply appears publicly beneath the customer's verified-purchase review.</p>{(data.sellerReviews||[]).map(review=><article className="seller-stat" key={review.id} style={{marginBottom:12}}><div className="seller-row" style={{justifyContent:'space-between'}}><strong>{review.product_name}</strong><span className="seller-pill">{'★'.repeat(Number(review.rating))} · {review.rating}/5</span></div><p style={{margin:'8px 0 4px'}}><b>{review.review_title||'Customer review'}</b></p><p className="seller-muted" style={{margin:'0 0 7px'}}>{review.review_body}</p><small className="seller-muted">{review.customer_name} · Order {review.order_number} · {new Date(review.created_at).toLocaleDateString('en-KE')}</small>{review.status!=='approved'&&<p className="seller-muted">Awaiting administrator moderation. You can reply after approval.</p>}{review.status==='approved'&&<><label className="seller-label" style={{marginTop:12}}>Your public response<textarea className="seller-input" rows={3} maxLength={1200} value={responses[review.id]??review.seller_response??''} onChange={event=>setResponses(current=>({...current,[review.id]:event.target.value}))} placeholder="Thank the customer and address their feedback…"/></label><button className="seller-btn" disabled={busy||!String(responses[review.id]??review.seller_response??'').trim()} onClick={async()=>{try{setBusy(true);const result=await api('review-response',{action:'review-response',review_id:review.id,response:responses[review.id]??review.seller_response??''});setNotice(result.message);await refresh()}catch(error){setError(error.message)}finally{setBusy(false)}}}>{review.seller_response?'Update response':'Publish response'}</button></>}</article>)}{!(data.sellerReviews||[]).length&&<p className="seller-muted">No customer reviews have been submitted for your products yet.</p>}</section>;
}

function SellerCampaigns({tab,data,api,refresh,setBusy,setNotice,setError,money}) {
 const [campaignChoice,setCampaignChoice]=useState('');
 const [campaignProductChoice,setCampaignProductChoice]=useState('');
 const [campaignDiscount,setCampaignDiscount]=useState('10');
 const campaigns=data?.campaigns||[];
 const products=(data?.products||[]).filter(p=>p.active!==false&&p.listing_status==='approved'&&p.listing_payment_status==='paid');
 const selected=campaigns.find(c=>String(c.id)===String(campaignChoice));
 const nominate=async event=>{
  event.preventDefault();
  if(!campaignChoice||!campaignProductChoice)return;
  try {
   setBusy(true);
   const result=await api('campaign-nomination',{action:'campaign-nomination',campaign_id:Number(campaignChoice),product_id:Number(campaignProductChoice),discount_percent:Number(campaignDiscount)});
   setNotice(result.message);
   setCampaignProductChoice('');
   await refresh();
  } catch(error) { setError(error.message||'Could not submit campaign nomination.'); }
  finally { setBusy(false); }
 };
 if(tab!=='campaigns')return null;
 return <div>
  <section className="seller-panel">
   <h3>Flash deals & campaigns</h3>
   <p className="seller-muted">Nominate your live products for ShoeShop campaigns. Your deal only becomes public after approval and only runs during the campaign dates.</p>
   {campaigns.length?<form className="seller-form" onSubmit={nominate}>
    <label className="seller-label">Available campaign
     <select className="seller-input" required value={campaignChoice} onChange={event=>setCampaignChoice(event.target.value)}>
      <option value="">Choose a campaign</option>
      {campaigns.map(c=><option value={c.id} key={c.id}>{c.name} · {new Date(c.starts_at).toLocaleDateString('en-KE')} – {new Date(c.ends_at).toLocaleDateString('en-KE')}</option>)}
     </select>
    </label>
    <label className="seller-label">Your live product
     <select className="seller-input" required value={campaignProductChoice} onChange={event=>setCampaignProductChoice(event.target.value)}>
      <option value="">Choose your product</option>
      {products.map(p=><option value={p.id} key={p.id}>{p.name} · {money(Number(p.price_kes||0))}</option>)}
     </select>
    </label>
    <label className="seller-label">Discount percentage
     <input className="seller-input" type="number" min={Math.max(1,Number(selected?.minimum_discount_percent||1))} max={Number(selected?.maximum_discount_percent||90)} value={campaignDiscount} onChange={event=>setCampaignDiscount(event.target.value)} required/>
    </label>
    <button className="seller-btn" disabled={!campaignChoice||!campaignProductChoice}>Nominate product</button>
   </form>:<p className="seller-muted">There are no campaigns accepting nominations right now. Check back soon.</p>}
  </section>
  <section className="seller-panel">
   <h3>My campaign nominations</h3>
   <div className="seller-table-wrap"><table className="seller-table"><thead><tr><th>Campaign</th><th>Product</th><th>Discount</th><th>Status</th></tr></thead>
    <tbody>{(data?.campaignNominations||[]).map(n=><tr key={n.id}><td>{n.campaign_name}</td><td>{n.product_name}</td><td>{n.discount_percent}%</td><td>{n.status}</td></tr>)}</tbody>
   </table></div>
   {!(data?.campaignNominations||[]).length&&<p className="seller-muted">You have not nominated any products yet.</p>}
  </section>
 </div>;
}

function SellerPage(){
 const[session,setSession]=useState(null),[checking,setChecking]=useState(true),[mode,setMode]=useState('choice'),[name,setName]=useState(''),[shopName,setShopName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[showPassword,setShowPassword]=useState(false),[phone,setPhone]=useState(''),[mpesaNumber,setMpesaNumber]=useState(''),[bio,setBio]=useState(''),[accepted,setAccepted]=useState(false);
 const[approvalPopup,setApprovalPopup]=useState(null),[reviewResponses,setReviewResponses]=useState({}),[messageThreads,setMessageThreads]=useState([]),[activeMessageThread,setActiveMessageThread]=useState(null),[sellerMessages,setSellerMessages]=useState([]),[sellerMessageDraft,setSellerMessageDraft]=useState(''),[campaignChoice,setCampaignChoice]=useState(''),[campaignProductChoice,setCampaignProductChoice]=useState(''),[campaignDiscount,setCampaignDiscount]=useState('10');
 const[data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[tab,setTab]=useState('overview'),[sidebarOpen,setSidebarOpen]=useState(()=>window.innerWidth>760),[productQuery,setProductQuery]=useState(''),[productStatusFilter,setProductStatusFilter]=useState('all');
 const[paymentDraft,setPaymentDraft]=useState({mpesa_type:'send_money',mpesa_number:'',pochi_number:'',till_number:'',paybill_number:'',paybill_account:'',account_name:'',bank_name:'',bank_account:'',instructions:''});
 const[profileDraft,setProfileDraft]=useState({display_name:'',phone:'',email:'',bio:'',payment_details:{mpesa_type:'send_money',mpesa_number:'',pochi_number:'',till_number:'',paybill_number:'',paybill_account:'',account_name:'',bank_name:'',bank_account:'',instructions:''}});
 const[accountName,setAccountName]=useState(''),[accountImage,setAccountImage]=useState(''),[accountCurrentPassword,setAccountCurrentPassword]=useState(''),[accountNewPassword,setAccountNewPassword]=useState(''),[accountConfirmPassword,setAccountConfirmPassword]=useState(''),[accountNotice,setAccountNotice]=useState(''),[accountError,setAccountError]=useState(''),[showAccountPasswords,setShowAccountPasswords]=useState(false);
 const[editingProduct,setEditingProduct]=useState(null),[editDraft,setEditDraft]=useState(null),[variantDraft,setVariantDraft]=useState([]);
 const[pkg,setPkg]=useState('per_product'),[payment,setPayment]=useState(null),[reference,setReference]=useState('');
 const[product,setProduct]=useState({name:'',category:'Shoes',price_kes:'',original_price_kes:'',promotion_starts_at:'',promotion_ends_at:'',description:'',image_url:'',gallery_images:[],stock_quantity:'',variants:[]});
 const[paymentRefs,setPaymentRefs]=useState({});
  const[today]=useState(()=>new Date().toISOString().slice(0,10));
  const[reportStart,setReportStart]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1).toISOString().slice(0,10));
  const[reportEnd,setReportEnd]=useState(()=>new Date().toISOString().slice(0,10));
  const[report,setReport]=useState(null),[reportBusy,setReportBusy]=useState(false),[selectedReceipt,setSelectedReceipt]=useState(null);
  const[receiptSettings,setReceiptSettings]=useState({business_address:'',tax_pin:'',receipt_logo_url:'',receipt_footer:'',return_policy:''});
 useEffect(()=>{let live=true;authClient.getSession().then(({data,error})=>{if(live&&!error&&data?.user)setSession(data)}).catch(()=>{}).finally(()=>{if(live)setChecking(false)});return()=>{live=false}},[]);
 useEffect(()=>{if(!sidebarOpen)return;const closeOnEscape=e=>{if(e.key==='Escape')setSidebarOpen(false)};document.addEventListener('keydown',closeOnEscape);return()=>document.removeEventListener('keydown',closeOnEscape)},[sidebarOpen]);
 const token=async()=>{const{data,error}=await authClient.token();if(error||!data?.token)throw new Error('Your sign-in session expired. Please sign in again.');return data.token};
 const api=async(action,body)=>{const t=await token();const response=await fetch('/api/sellers',{method:body?'POST':'GET',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Seller service unavailable.');return result};
  const loadReport=async()=>{setReportBusy(true);setError('');try{const t=await token();const q=new URLSearchParams({report:'1',start:reportStart,end:reportEnd});const response=await fetch('/api/sellers?'+q.toString(),{headers:{Authorization:'Bearer '+t}});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Could not load sales statement.');setReport(result)}catch(e){setError(e.message)}finally{setReportBusy(false)}};
  const downloadReport=()=>{if(!report)return;const rows=[['ShoeShop seller sales statement'],['Seller',data?.seller?.display_name||''],['Period',report.start+' to '+report.end],[],['Summary','Value (KSh)'],['Paid sales',report.totals?.gross_sales_kes||0],['Paid orders',report.totals?.paid_orders||0],[],['Monthly breakdown'],['Month','Paid sales','Paid orders'],...(report.monthly||[]).map(x=>[x.month,x.gross_sales_kes,x.paid_orders]),[],['Product performance'],['Product','Units sold','Paid sales'],...(report.products||[]).map(x=>[x.name,x.units_sold,x.gross_sales_kes])];const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='shoeshop-sales-statement-'+report.start+'-to-'+report.end+'.csv';a.click();URL.revokeObjectURL(url)};

 const loadSellerMessages=async(conversationId)=>{const t=await token();const url='/api/messages?seller=1'+(conversationId?'&conversation_id='+encodeURIComponent(conversationId):'');const response=await fetch(url,{headers:{Authorization:'Bearer '+t}});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Could not load messages.');if(conversationId)setSellerMessages(result.messages||[]);else setMessageThreads(result.conversations||[]);return result;};
 const sellerConversationAction=async(action,thread)=>{if(!thread?.id)return;try{setBusy(true);const t=await token();const response=await fetch('/api/messages?seller=1',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({action,conversation_id:thread.id})});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Could not update this conversation.');setActiveMessageThread(current=>current?.id===thread.id?{...current,...result.conversation}:current);setMessageThreads(current=>current.map(item=>item.id===thread.id?{...item,...result.conversation}:item));setNotice(result.message||'Conversation updated.');await loadSellerMessages();}catch(e){setError(e.message)}finally{setBusy(false)}};
 const sendSellerReply=async e=>{e.preventDefault();if(!activeMessageThread||!sellerMessageDraft.trim())return;try{setBusy(true);const t=await token();const response=await fetch('/api/messages?seller=1',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({conversation_id:activeMessageThread.id,message:sellerMessageDraft})});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Could not send your reply.');setSellerMessageDraft('');await loadSellerMessages(activeMessageThread.id);await loadSellerMessages();}catch(e){setError(e.message)}finally{setBusy(false)}};
 useEffect(()=>{if(tab==='messages'&&data?.seller?.status==='approved'){loadSellerMessages().catch(e=>setError(e.message))}},[tab,data?.seller?.id]);
 const refresh=async()=>{try{const result=await api();setData(result);if(result.seller){setProfileDraft({display_name:result.seller.display_name||'',phone:result.seller.phone||'',email:result.seller.email||'',bio:result.seller.bio||'',payment_details:result.seller.pending_payment_details&&Object.keys(result.seller.pending_payment_details).length?result.seller.pending_payment_details:(result.seller.payment_details||{mpesa_number:result.seller.mpesa_number||''})});}if(result.seller)setReceiptSettings({business_address:result.seller.business_address||'',tax_pin:result.seller.tax_pin||'',receipt_logo_url:result.seller.receipt_logo_url||'',receipt_footer:result.seller.receipt_footer||'',return_policy:result.seller.return_policy||''})}catch(e){setError(e.message)}};
 useEffect(()=>{const approved=(data?.notifications||[]).find(n=>n.notification_type==='seller_status'&&!n.read_at&&/approved/i.test((n.message||'')+' '+(n.title||'')));if(approved){let shown=false;try{shown=localStorage.getItem('shoeshop-approval-popup-'+approved.id)==='shown'}catch{}if(!shown)setApprovalPopup(approved)}},[data]);
 const addProductPhotos=async(files,setter,draft)=>{const selected=Array.from(files||[]);if(!selected.length)return;const existingCount=[draft.image_url,...(draft.gallery_images||[])].filter(Boolean).length;const slots=Math.max(0,4-existingCount);if(!slots){setNotice('This product already has the maximum of 4 photos. Remove one before adding another.');return}try{const prepared=[];for(const file of selected.slice(0,slots)){if(prepared.length>=slots)break;const dataUrl=await (await import('./productPhoto.js')).prepareProductPhoto(file);const [header,data]=dataUrl.split(',');const mimeType=header.startsWith('data:image/')&&header.endsWith(';base64')?header.slice(5,header.indexOf(';')):'';if(!mimeType||!data)throw new Error('Could not prepare this product photo.');const uploaded=await api('upload-photo',{action:'upload-photo',mimeType,data});prepared.push(uploaded.url)}setter(d=>{const current=[d.image_url,...(d.gallery_images||[])].filter(Boolean);const remaining=Math.max(0,4-current.length);const next=[...current,...prepared.slice(0,remaining)];return {...d,image_url:next[0]||'',gallery_images:next.slice(1)}});setNotice('Product photos uploaded and ready. The first photo is the main cover. Maximum 4 photos per product.')}catch(error){setError(error.message||'Could not upload these photos.')}};
 const updatePhotoOrder=(setter,index,direction)=>setter(d=>{const photos=[d.image_url,...(d.gallery_images||[])].filter(Boolean);const target=index+direction;if(target<0||target>=photos.length)return d;[photos[index],photos[target]]=[photos[target],photos[index]];return {...d,image_url:photos[0]||'',gallery_images:photos.slice(1)}});
 const removeProductPhoto=(setter,index)=>setter(d=>{const photos=[d.image_url,...(d.gallery_images||[])].filter(Boolean).filter((_,i)=>i!==index);return {...d,image_url:photos[0]||'',gallery_images:photos.slice(1)}});
 const photoManager=(draft,setter)=><div className="seller-label"><strong>Product photos</strong><p className="seller-muted">Add up to 4 clear angles: front, side, back and sole. The first photo is the main cover shown in the shop. Photos are resized and compressed before saving.</p><div className="seller-photo-actions"><label className="seller-btn light">Take photo<input className="seller-input" type="file" capture="environment" accept="image/png,image/jpeg,image/webp" onChange={e=>{addProductPhotos(e.target.files,setter,draft);e.target.value=''}}/></label><label className="seller-btn light">Choose photos<input className="seller-input" type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={e=>{addProductPhotos(e.target.files,setter);e.target.value=''}}/></label></div><label className="seller-label">Main photo URL (optional)<input className="seller-input" value={draft.image_url?.startsWith('data:')?'':draft.image_url||''} onChange={e=>setter(d=>({...d,image_url:e.target.value}))} placeholder="https://…"/></label><div className="seller-photo-gallery">{[draft.image_url,...(draft.gallery_images||[])].filter(Boolean).map((src,index)=><div className="seller-photo-thumb" key={index}><img src={src} alt={'Product view '+(index+1)}/><div><strong>{index===0?'MAIN COVER':'PHOTO '+(index+1)}</strong><button type="button" className="seller-btn light" disabled={index===0} onClick={()=>updatePhotoOrder(setter,index,-1)}>←</button><button type="button" className="seller-btn light" disabled={index===[draft.image_url,...(draft.gallery_images||[])].filter(Boolean).length-1} onClick={()=>updatePhotoOrder(setter,index,1)}>→</button><button type="button" className="seller-btn light" onClick={()=>removeProductPhoto(setter,index)}>Remove</button></div></div>)}</div><small className="seller-muted">JPEG, PNG or WebP · maximum 4 photos · up to 5 MB each before compression.</small></div>;
 const beginProductEdit=p=>{setEditingProduct(p.id);setEditDraft({name:p.name,category:p.category,description:p.description||'',price_kes:String(p.promotion_price_kes??p.price_kes),original_price_kes:p.original_price_kes==null?'':String(p.original_price_kes),promotion_starts_at:p.promotion_starts_at?localDateTime(p.promotion_starts_at):'',promotion_ends_at:p.promotion_ends_at?localDateTime(p.promotion_ends_at):'',image_url:p.image_url||'',gallery_images:Array.isArray(p.gallery_images)?p.gallery_images:[],stock_quantity:p.variants?.length?'':(p.stock_quantity==null?'':String(p.stock_quantity))});setVariantDraft((p.variants||[]).map(v=>({...v,stock_quantity:String(v.stock_quantity),price_kes:String(v.price_kes)})))};
 const removeSellerProduct=async p=>{if(!window.confirm('Remove "'+p.name+'" from your shop? Its existing order and sales history will be kept.'))return;setBusy(true);setError('');try{const r=await api('product-remove',{action:'product-remove',product_id:p.id});setNotice(r.message);if(editingProduct===p.id){setEditingProduct(null);setEditDraft(null)}await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
  const saveProductEdit=async e=>{e.preventDefault();setBusy(true);setError('');try{const payload={action:'product-update',product_id:editingProduct,...editDraft,promotion_starts_at:editDraft.promotion_starts_at?new Date(editDraft.promotion_starts_at).toISOString():'',promotion_ends_at:editDraft.promotion_ends_at?new Date(editDraft.promotion_ends_at).toISOString():''};const r=await api('product-update',payload);setNotice(r.message);setEditingProduct(null);setEditDraft(null);await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const saveVariants=async()=>{if(!editingProduct)return;setBusy(true);setError('');try{const variants=variantDraft.map(v=>({...v,stock_quantity:Number(v.stock_quantity),price_kes:Number(v.price_kes)}));const r=await api('product-variants',{action:'product-variants',product_id:editingProduct,variants});setNotice(r.message);await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const saveProfile=async e=>{e.preventDefault();setBusy(true);setError('');try{const r=await api('profile-update',{action:'profile-update',...profileDraft});setNotice(r.message);await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const saveReceiptSettings=async e=>{e.preventDefault();setBusy(true);setError('');try{const r=await api('receipt-settings',{action:'receipt-settings',...receiptSettings});setNotice(r.message);await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 useEffect(()=>{if(session?.user){setAccountName(session.user.name||'');setAccountImage(session.user.image||'');refresh()}},[session?.user?.id]);
 const saveAccountIdentity=async e=>{e.preventDefault();setBusy(true);setAccountError('');setAccountNotice('');try{if(accountName.trim().length<2)throw new Error('Enter your full name.');const{error}=await authClient.updateUser({name:accountName.trim(),image:accountImage||null});if(error)throw new Error(error.message||'Could not update your account profile.');const{data}=await authClient.getSession();if(data?.user)setSession(data);setAccountNotice('Your sign-in profile has been updated.')}catch(e){setAccountError(e.message||'Could not update your account profile.')}finally{setBusy(false)}};
 const changeAccountPassword=async e=>{e.preventDefault();setBusy(true);setAccountError('');setAccountNotice('');try{if(accountNewPassword.length<8)throw new Error('Use at least 8 characters for your new password.');if(accountNewPassword!==accountConfirmPassword)throw new Error('The new passwords do not match.');const{error}=await authClient.changePassword({currentPassword:accountCurrentPassword,newPassword:accountNewPassword,revokeOtherSessions:true});if(error)throw new Error(error.message||'Could not change password. Check your current password.');setAccountCurrentPassword('');setAccountNewPassword('');setAccountConfirmPassword('');setAccountNotice('Your sign-in password has been changed.')}catch(e){setAccountError(e.message||'Could not change password.')}finally{setBusy(false)}};
 const signIn=async e=>{e.preventDefault();setBusy(true);setError('');try{const{data,error}=await authClient.signIn.email({email:email.trim().toLowerCase(),password});if(error)throw new Error(error.message||'Sign in failed.');setSession(data?.user?{user:data.user}:null)}catch(e){setError(e.message)}finally{setBusy(false)}};
 const signUp=async e=>{e.preventDefault();setBusy(true);setError('');try{const{data,error}=await authClient.signUp.email({email:email.trim().toLowerCase(),password,name:name.trim()});if(error)throw new Error(error.message||'Registration failed.');const{data:s}=await authClient.getSession();if(s?.user){await api('register',{action:'register',display_name:shopName.trim()||name.trim(),phone,payment_details:paymentDraft,email,bio,accept_terms:accepted,terms_version:TERMS_VERSION});setSession(s);await refresh();setNotice('ShoeShop account and seller application created. Your shop and payment details are now awaiting administrator approval.')}else{setMode('login');setNotice('Account created. Verify your email, then sign in to submit your saved seller application details.')}}catch(e){setError(e.message)}finally{setBusy(false)}};
 const submitSeller=async e=>{e.preventDefault();setBusy(true);setError('');try{await api('register',{action:'register',display_name:shopName.trim()||name,phone,payment_details:paymentDraft,email,bio,accept_terms:accepted,terms_version:TERMS_VERSION});await refresh();setNotice('Seller application submitted. The administrator must approve it before listings can be submitted.')}catch(e){setError(e.message)}finally{setBusy(false)}};
 const createPayment=async()=>{setBusy(true);setError('');try{const r=await api('listing-payment',{action:'listing-payment',package_code:pkg});setPayment(r.payment);setNotice(r.message);await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const submitReference=async e=>{e.preventDefault();setBusy(true);setError('');try{await api('submit-reference',{action:'submit-reference',payment_id:payment.id,payment_reference:reference});setPayment(null);setReference('');setNotice('Reference submitted. Wait for administrator verification.');await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const submitProduct=async e=>{e.preventDefault();setBusy(true);setError('');try{const result=await api('product',{action:'product',payment_id:Number(product.payment_id),...product,variants:(product.variants||[]).map(v=>({...v,stock_quantity:Number(v.stock_quantity),price_kes:Number(v.price_kes)})),promotion_starts_at:product.promotion_starts_at?new Date(product.promotion_starts_at).toISOString():'',promotion_ends_at:product.promotion_ends_at?new Date(product.promotion_ends_at).toISOString():''});setProduct({name:'',category:'Shoes',price_kes:'',original_price_kes:'',promotion_starts_at:'',promotion_ends_at:'',description:'',image_url:'',gallery_images:[],stock_quantity:'',variants:[]});setNotice(result.message||'Product listing saved successfully.');await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const updateSellerOrder=async(order,status)=>{setBusy(true);setError('');try{const r=await api('order-status',{action:'order-status',seller_order_id:order.id,status});setNotice(r.message);await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const receiptReference=order=>'SS-'+String(order.order_number||order.id).replace(/[^a-zA-Z0-9-]/g,'')+'-'+order.id;
 const receiptText=order=>[data?.seller?.display_name||'Business receipt','Receipt: '+receiptReference(order),'Date: '+new Date(order.order_created_at).toLocaleString('en-KE'),'Customer: '+(order.customer_name||'Walk-in customer'),order.phone?'Phone: '+order.phone:'','--------------------------------',...(order.items||[]).map(item=>item.name+' x '+item.quantity+(item.size?' / '+item.size:'')+' — '+money(item.lineTotal)),'--------------------------------','TOTAL: '+money(order.gross_sales_kes),'Payment: '+String(order.payment_status||'pending').toUpperCase(),'Served by '+(data?.seller?.display_name||'Seller'),data?.seller?.phone?'Contact: '+data.seller.phone:'',data?.seller?.business_address||'',(data?.seller?.tax_pin?'Tax PIN: '+data.seller.tax_pin:''),data?.seller?.return_policy?'Returns: '+data.seller.return_policy:'',data?.seller?.receipt_footer||'','Shoeshop Marketplace'].filter(Boolean).join('\n');
 const shareReceipt=async order=>{const text=receiptText(order);if(navigator.share){try{await navigator.share({title:'Receipt '+receiptReference(order),text});return}catch(e){if(e?.name==='AbortError')return}}if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);setNotice('Receipt copied. You can paste it into WhatsApp or another social app.')}else{window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener,noreferrer')}};
 const shareReceiptWhatsApp=order=>window.open('https://wa.me/?text='+encodeURIComponent(receiptText(order)),'_blank','noopener,noreferrer');
 const confirmSellerPayment=async order=>{const reference=String(paymentRefs[order.id]||'').trim().toUpperCase();if(reference.length<6){setError('Enter the M-Pesa transaction reference before confirming payment.');return}setBusy(true);setError('');try{const r=await api('confirm-payment',{action:'confirm-payment',seller_order_id:order.id,payment_reference:reference});setNotice(r.message);setPaymentRefs(current=>({...current,[order.id]:''}));await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const markNotificationRead=async notification=>{const action=notification.read_at?'notification-unread':'notification-read';setBusy(true);setError('');try{await api(action,{action,notification_id:notification.id});await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const markAllNotificationsRead=async()=>{setBusy(true);setError('');try{await api('notifications-read-all',{action:'notifications-read-all'});await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const clearNotification=async notification=>{setBusy(true);setError('');try{await api('notification-clear',{action:'notification-clear',notification_id:notification.id});await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const clearReadNotifications=async()=>{setBusy(true);setError('');try{await api('notifications-clear-read',{action:'notifications-clear-read'});await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const dismissApprovalPopup=()=>{if(approvalPopup){try{localStorage.setItem('shoeshop-approval-popup-'+approvalPopup.id,'shown')}catch{}setApprovalPopup(null)}};

 const signOut=async()=>{await authClient.signOut();setSession(null);setData(null)};
 const discountPercent=product.original_price_kes&&Number(product.original_price_kes)>Number(product.price_kes)?Math.round((1-Number(product.price_kes)/Number(product.original_price_kes))*100):0;
 const visibleSellerProducts=(data?.products||[]).filter(p=>{const q=productQuery.trim().toLowerCase();const matches=!q||[p.name,p.category,p.description,p.listing_status,p.listing_review_note,...(p.variants||[]).flatMap(v=>[v.size,v.color])].some(v=>String(v||'').toLowerCase().includes(q));return matches&&(productStatusFilter==='all'||String(p.listing_status||'').toLowerCase()===productStatusFilter)});
 const lowStockItems=(data?.products||[]).flatMap(p=>p.variants?.length?p.variants.filter(v=>Number(v.stock_quantity)<=5).map(v=>({product:p.name,size:v.size,color:v.color,quantity:Number(v.stock_quantity)})):(p.stock_quantity==null?[]:(Number(p.stock_quantity)<=5?[{product:p.name,size:'',color:'',quantity:Number(p.stock_quantity)}]:[])));
 const exportSellerProducts=()=>{const rows=[['Product ID','Product','Category','Base price KSh','Size','Colour','Colour hex','Stock quantity','Variant price KSh','Listing status','Review note','Created at']];visibleSellerProducts.forEach(p=>{if(p.variants?.length)p.variants.forEach(v=>rows.push([p.id,p.name,p.category,p.price_kes,v.size,v.color,v.color_hex,v.stock_quantity,v.price_kes,p.listing_status,p.listing_review_note,p.created_at]));else rows.push([p.id,p.name,p.category,p.price_kes,'','','',p.stock_quantity??'Made to order','',p.listing_status,p.listing_review_note,p.created_at])});downloadProductCsv('shoeshop-my-products-'+new Date().toISOString().slice(0,10)+'.csv',rows)};
 const approvedPayments=(data?.payments||[]).filter(p=>p.payment_status==='paid'&&p.billing_type==='one_time'&&Number((p.product_ids||[]).length)<Number(p.product_limit));
 if(checking)return <main className="seller-shell"><div className="seller-panel">Loading seller workspace…</div></main>;
 return <main className="seller-shell"><style>{`
 .seller-shell{min-height:100vh;background:#f4f6f8;color:#18202a;padding:28px 16px 60px;font-family:Inter,system-ui,sans-serif}.seller-wrap{max-width:1080px;margin:auto}.seller-top{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:24px}.seller-brand{display:flex;align-items:center;gap:12px}.seller-mark{width:44px;height:44px;border-radius:14px;background:#13283f;color:white;display:grid;place-items:center}.seller-panel{background:white;border:1px solid #e5e9ee;border-radius:18px;padding:22px;box-shadow:0 12px 36px #10243a0a;margin-bottom:18px}.seller-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.seller-stat{padding:18px;border:1px solid #e7ebef;border-radius:14px;background:#fff}.seller-btn{border:0;border-radius:10px;background:#142c45;color:white;padding:11px 16px;font-weight:650;cursor:pointer}.seller-btn:disabled{opacity:.5;cursor:not-allowed}.seller-btn.light{background:#edf2f6;color:#1a2a3b}.seller-input{width:100%;padding:12px;border:1px solid #d7dfe7;border-radius:10px;background:#fff;color:#18202a;box-sizing:border-box;margin-top:6px}.seller-label{display:block;font-size:13px;font-weight:650;margin:12px 0}.seller-nav{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}.seller-nav button{border:1px solid #dce3e9;border-radius:10px;padding:9px 13px;background:#fff;color:#34465a}.seller-nav button.active{background:#142c45;color:#fff}.seller-table{width:100%;border-collapse:collapse;font-size:13px}.seller-table th,.seller-table td{text-align:left;padding:12px 8px;border-bottom:1px solid #edf0f3;vertical-align:top}.seller-muted{color:#687786;font-size:13px}.seller-alert{padding:12px 14px;border-radius:10px;margin:12px 0;background:#fff4e5;color:#82500b}.seller-success{padding:12px 14px;border-radius:10px;margin:12px 0;background:#eaf7ef;color:#17643a}.seller-form{max-width:600px}.seller-row{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.seller-cardtitle{font-weight:750;margin-bottom:8px}.seller-pill{font-size:11px;border-radius:30px;padding:4px 8px;background:#eef2f5;color:#405365}.seller-pill.ok{background:#e8f6ed;color:#1b7041}.seller-stock-alert{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 16px;margin:12px 0 16px;border:1px solid #f1d6a7;border-radius:12px;background:#fff8eb;color:#80551a}.seller-stock-alert strong{font-size:13px}.seller-stock-alert p{margin:5px 0 0;font-size:12px;color:#826b49}.seller-stock-pill{display:inline-block;margin:4px 0 0;padding:3px 7px;border-radius:20px;font-size:10px;font-weight:750}.seller-stock-pill.low{background:#fff0d6;color:#8a5a10}.seller-stock-pill.empty{background:#fde8e7;color:#a02f2a}.seller-stock-alert .seller-btn{white-space:nowrap}.seller-notice{display:flex;justify-content:space-between;gap:14px;align-items:flex-start;padding:15px;border:1px solid #e6ebef;border-radius:13px;margin:10px 0;background:#fff}.seller-notice.unread{background:#f2f7fc;border-color:#c8d8e8}.seller-notice p{margin:6px 0;color:#586879;font-size:13px;line-height:1.5}.seller-notice time{font-size:11px;color:#718091;white-space:nowrap}.seller-notice-icon{width:34px;height:34px;border-radius:10px;background:#e7eef5;color:#1c3a56;display:grid;place-items:center;flex-shrink:0}.receipt-overlay{position:fixed;inset:0;z-index:1000;background:#101820b8;display:flex;flex-direction:column;align-items:center;overflow:auto;padding:18px 12px 28px}.receipt-actions{width:min(100%,420px);display:flex;gap:7px;justify-content:center;flex-wrap:wrap;margin-bottom:12px}.receipt-actions .seller-btn{font-size:12px;padding:9px 11px}.receipt-paper{width:80mm;max-width:100%;background:#fff;color:#111;padding:5mm 4mm;font:12px/1.4 'Courier New',monospace;box-shadow:0 8px 35px #0003;overflow-wrap:anywhere}.receipt-center{text-align:center}.receipt-shop{display:block;font-size:18px;letter-spacing:.3px}.receipt-rule{white-space:nowrap;overflow:hidden;margin:8px 0}.receipt-item{margin:8px 0}.receipt-item-line,.receipt-total{display:flex;justify-content:space-between;gap:8px}.receipt-total{font-size:15px;font-weight:bold}.receipt-payment{margin-top:16px}.receipt-paper small{font-size:10px}@media print{body *{visibility:hidden!important}.receipt-paper,.receipt-paper *{visibility:visible!important}.receipt-overlay{position:absolute!important;inset:0!important;display:block!important;padding:0!important;background:#fff!important;overflow:visible!important}.receipt-actions{display:none!important}.receipt-paper{position:absolute!important;left:0!important;top:0!important;width:80mm!important;max-width:80mm!important;padding:3mm!important;box-shadow:none!important;margin:0!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}@page{size:80mm auto;margin:0}}@media(max-width:700px){.seller-grid{grid-template-columns:1fr}.seller-top{align-items:flex-start}.seller-panel{padding:16px}.seller-table{display:block;overflow-x:auto;white-space:nowrap}}
/* Seller workspace consistency and mobile refinement */
.seller-shell{min-height:100vh;background:#f5f3ed;color:#292a24}
.seller-wrap{max-width:1240px;padding:28px 22px 54px}
.seller-top{position:relative;padding:16px 19px;margin-bottom:20px;border-radius:6px;background:#292a24;color:#f5f3ed;box-shadow:0 8px 24px #292a2412}
.seller-brand strong{font-family:'Playfair Display',Georgia,serif;font-weight:500;letter-spacing:-.02em}
.seller-brand .seller-muted{color:#c8c0b3;font-size:11px}
.seller-mark{display:grid;place-items:center;width:43px;height:43px;border:1px solid #665b4f;border-radius:5px;background:#39382f;color:#e0a17e}
.seller-panel{padding:22px;background:#fff;border:1px solid #e4dfd5;border-radius:6px;box-shadow:0 8px 24px #292a2408}
.seller-panel h2,.seller-panel h3{color:#292a24;font-family:'Playfair Display',Georgia,serif;font-weight:500}
.seller-muted{color:#777166;line-height:1.65}
.seller-nav{display:flex;flex-wrap:nowrap;gap:7px;margin:0 0 18px;padding:7px;overflow-x:auto;border:1px solid #ded8cc;border-radius:5px;background:#eeeae1;scrollbar-width:thin;scrollbar-color:#bd805f #eeeae1}
.seller-nav button{flex:0 0 auto;min-height:40px;padding:9px 13px;border:1px solid transparent;border-radius:4px;background:transparent;color:#514b42;font-size:11px;font-weight:700;white-space:nowrap}
.seller-nav button:hover{border-color:#d5c5b6;background:#fff}
.seller-nav button.active{border-color:#292a24;background:#292a24;color:#fff}
.seller-nav button:focus-visible,.seller-btn:focus-visible{outline:2px solid #bd805f;outline-offset:3px}
.seller-grid{gap:12px}
.seller-stat{min-width:0;padding:18px;background:#fff;border:1px solid #e4dfd5;border-radius:5px}
.seller-stat h2{margin:8px 0 0;color:#292a24;font-family:'Playfair Display',Georgia,serif;font-size:clamp(21px,2.5vw,29px);font-weight:500;overflow-wrap:anywhere}
.seller-pill{display:inline-flex;align-items:center;min-height:26px;padding:5px 10px;border:1px solid #e3ddd2;border-radius:4px;background:#f3f0e9;color:#62594d;font-size:9px;font-weight:800;letter-spacing:.045em;text-transform:capitalize}
.seller-pill.ok{border-color:#d4e3d1;background:#edf4ea;color:#365b39}
.seller-btn{min-height:42px;padding:10px 16px;border:1px solid #a65c3d;border-radius:4px;background:#a65c3d;color:#fff;font-size:11px;font-weight:750}
.seller-btn.light{border-color:#ded7cb;background:#faf8f3;color:#514b42}
.seller-label{display:grid;gap:7px;color:#5f594f;font-size:11px;font-weight:700}
.seller-input{width:100%;min-height:42px;padding:10px 12px;border:1px solid #dcd5c9;border-radius:4px;background:#fff;color:#292a24;font:inherit;font-size:13px}
.seller-input:focus{outline:3px solid #a65c3d18;border-color:#a65c3d}
.seller-alert,.seller-success{padding:12px 14px;border-radius:4px;font-size:12px;line-height:1.6}
.seller-alert{border:1px solid #ead5c5;border-left:4px solid #a65c3d;background:#fbf3ee;color:#68422f}
.seller-success{border:1px solid #d8e4d1;border-left:4px solid #648269;background:#f1f6ee;color:#365b3d}
.seller-table{width:100%;border-collapse:collapse}
.seller-table th{padding:12px 10px;background:#f8f6f1;color:#62594d;font-size:9px;letter-spacing:.08em;text-align:left;text-transform:uppercase}
.seller-table td{padding:12px 10px;border-bottom:1px solid #e9e4da;color:#514b42;font-size:11px;vertical-align:middle}
.seller-table tr:hover td{background:#fcfaf6}
.seller-notice{padding:14px;border:1px solid #e6e1d7;border-radius:5px;background:#fff}
.seller-notice.unread{border-left:3px solid #a65c3d;background:#faf5ef}
.seller-notice-icon{background:#f1e4db;color:#8f4c32;border-radius:5px}
@media(max-width:700px){
 .seller-wrap{padding:14px 10px 34px}
 .seller-top{padding:13px;border-radius:5px}
 .seller-brand strong{font-size:16px!important}
 .seller-panel{padding:15px 12px;border-radius:5px}
 .seller-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 .seller-stat{padding:13px 11px}
 .seller-stat h2{font-size:20px}
 .seller-nav{margin-inline:-1px}
 .seller-nav button{min-height:42px;padding:9px 11px}
 .seller-row{flex-wrap:wrap}
 .seller-table-wrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}
 .seller-table{min-width:640px}
 .seller-form{max-width:100%}
}
@media(max-width:380px){.seller-grid{grid-template-columns:1fr}.seller-top{align-items:flex-start}.seller-brand{gap:9px}}


@media(max-width:700px){.seller-panel:has(.seller-table){max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.seller-panel .seller-table{min-width:640px}}
`}
</style><style>{`
/* Shoeshop seller workspace brand alignment */
.seller-shell{background:#f5f3ed;color:#292a24;font-family:'DM Sans',Inter,system-ui,sans-serif}
.seller-wrap{max-width:1240px}
.seller-mark{background:#292a24;color:#fff;border-radius:12px}
.seller-panel{border:1px solid #e3dfd5;border-radius:12px;box-shadow:0 10px 30px #292a2408}
.seller-stat{border:1px solid #e6e1d7;border-radius:10px;background:#fff}
.seller-btn{background:#a65c3d;border-radius:7px;color:#fff;transition:background .18s,transform .18s}
.seller-btn:hover:not(:disabled){background:#8f4c32;transform:translateY(-1px)}
.seller-btn.light{background:#eeeae1;color:#292a24;border:1px solid #ded8cc}
.seller-btn.light:hover:not(:disabled){background:#e5ded2}
.seller-input{border:1px solid #d9d3c8;border-radius:7px;background:#fff;color:#292a24}
.seller-input:focus{outline:3px solid #bd805f35;border-color:#a65c3d}
.seller-nav{gap:7px;padding-bottom:5px}
.seller-nav button{border:1px solid #ded8cc;border-radius:7px;background:#fff;color:#514b42;padding:10px 14px}
.seller-nav button.active{background:#292a24;border-color:#292a24;color:#fff}
.seller-pill{background:#eeeae1;color:#514b42;border-radius:5px}
.seller-pill.ok{background:#e8efe5;color:#365b3d}
.seller-alert{background:#f8eee4;color:#86502f;border:1px solid #ead5c5}
.seller-success{background:#edf2e9;color:#365b3d;border:1px solid #d8e4d1}
.seller-table th{color:#62594d;font-size:11px;letter-spacing:.06em;text-transform:uppercase;background:#f8f6f1}
.seller-table th,.seller-table td{border-bottom-color:#e9e4da}
.seller-notice{border-radius:10px;border-color:#e6e1d7}
.seller-notice.unread{background:#f7f0e9;border-color:#d9b49f}
.seller-notice-icon{background:#f1e4db;color:#8f4c32;border-radius:8px}
@media(max-width:700px){
 .seller-shell{padding:18px 11px 38px}
 .seller-top{gap:10px}
 .seller-brand{min-width:0}
 .seller-panel{border-radius:10px;padding:15px}
 .seller-nav{margin-inline:-2px;padding:5px 2px 10px}
 .seller-nav button{font-size:12px;padding:9px 11px}
 .seller-row{align-items:flex-start}
 .seller-table{font-size:12px}
}
/* Final seller-tab consistency pass: presentation only */
.seller-main{display:grid;gap:16px;align-content:start}
.seller-main>.seller-grid{margin-bottom:0}
.seller-main>.seller-panel{margin:0;min-width:0}
.seller-main .seller-stat{transition:border-color .18s ease,box-shadow .18s ease}
.seller-main .seller-stat:hover{border-color:#d4c5b5;box-shadow:0 8px 22px #292a240b}
.seller-main .seller-panel h3{font-size:clamp(18px,2vw,22px);line-height:1.25;margin-top:0}
.seller-main .seller-panel>p:first-of-type{max-width:820px}
.seller-main .seller-row{row-gap:10px}
.seller-main .seller-pill{white-space:nowrap}
.seller-main .seller-table-wrap{width:100%;overflow-x:auto}
.seller-main .seller-table{min-width:600px}
.seller-main .seller-table td{line-height:1.5}
.seller-main .seller-table td .seller-muted{margin-top:3px}
.seller-main .seller-notice{align-items:center}
.seller-main .seller-notice>button{flex:0 0 auto}
.seller-main .seller-alert,.seller-main .seller-success{margin:0 0 14px}
.seller-main .seller-form{width:100%;max-width:680px}
.seller-main .seller-form .seller-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.seller-main input,.seller-main select,.seller-main textarea{max-width:100%}
@media(max-width:760px){
 .seller-main{gap:12px}
 .seller-main>.seller-panel{padding:15px 13px}
 .seller-main .seller-stat{padding:13px}
 .seller-main .seller-form .seller-grid{grid-template-columns:1fr}
 .seller-main .seller-notice{align-items:flex-start;flex-direction:column}
 .seller-main .seller-notice>button{width:100%}
 .seller-main .seller-row>button{max-width:100%}
 .seller-main .seller-table{min-width:560px}
 .seller-main .seller-panel:has(.seller-table){overflow-x:auto;-webkit-overflow-scrolling:touch}
}
@media(max-width:380px){
 .seller-main .seller-grid{grid-template-columns:1fr}
 .seller-main .seller-stat h2{font-size:19px}
}
`}</style>
 <style>{`
/* Seller portal side navigation refresh — presentation only */
.seller-shell{padding:20px 20px 44px!important;background:#f5f3ed!important}
.seller-wrap{max-width:1440px!important;padding:0!important}
.seller-top{position:relative;z-index:910;min-height:74px;display:flex;align-items:center;gap:16px;padding:12px 18px!important;margin-bottom:20px!important;border:1px solid #e4dfd5;background:#292a24!important;color:#f5f3ed;box-shadow:0 8px 26px #292a2410}
.seller-top .seller-brand{flex:1;min-width:0}
.seller-top .seller-muted{color:#c8c0b3}
.seller-menu-toggle,.seller-bell{position:relative;display:grid;place-items:center;flex:0 0 42px;width:42px;height:42px;border:1px solid #665b4f;border-radius:8px;background:#39382f;color:#fff;cursor:pointer}
.seller-bell span{position:absolute;top:-5px;right:-5px;min-width:17px;height:17px;padding:0 4px;border-radius:20px;background:#a65c3d;color:white;font-size:10px;font-weight:800;display:grid;place-items:center}
.seller-sidebar-backdrop{display:none}
.seller-sidebar{position:fixed!important;z-index:900;top:104px;left:20px;bottom:20px;width:258px;display:flex!important;flex-direction:column;align-items:stretch;gap:5px!important;margin:0!important;padding:14px!important;overflow-y:auto;overflow-x:hidden;border:1px solid #ded8cc!important;border-radius:12px!important;background:#fff!important;box-shadow:0 14px 40px #292a2412;transition:width .22s ease,transform .22s ease}
.seller-sidebar button{display:flex!important;align-items:center;gap:12px;min-height:46px!important;width:100%;padding:10px 12px!important;text-align:left;border:1px solid transparent!important;border-radius:7px!important;background:transparent!important;color:#514b42!important;font-size:12px!important;font-weight:700;white-space:nowrap}
.seller-sidebar button svg{flex:0 0 18px}
.seller-sidebar button:hover{background:#f5f1e9!important}
.seller-sidebar button.active{background:#292a24!important;border-color:#292a24!important;color:#fff!important}
.seller-nav-count{margin-left:auto;padding:2px 7px;border-radius:20px;background:#a65c3d;color:#fff;font-size:10px}
.seller-sidebar-foot{display:grid;gap:7px;margin-top:auto;padding-top:16px;border-top:1px solid #e9e4da}
.seller-back-shop,.seller-signout{display:flex;align-items:center;gap:11px;min-height:44px;padding:10px 12px;border:1px solid #ded8cc;border-radius:7px;background:#f7f4ed;color:#514b42;text-decoration:none;font-size:12px;font-weight:750}
.seller-signout{width:100%;background:#292a24;color:#fff;border-color:#292a24;cursor:pointer}
.seller-back-shop:hover{background:#eee8dc}
.seller-main{min-width:0;margin-left:278px;transition:margin-left .22s ease}
.seller-sidebar.closed{transform:translateX(calc(-100% - 28px))}
.seller-sidebar button:focus-visible,.seller-back-shop:focus-visible,.seller-signout:focus-visible{outline:2px solid #a65c3d;outline-offset:2px}
.seller-wrap:has(.seller-sidebar.closed) .seller-main{margin-left:0}
@media(max-width:760px){
 .seller-sidebar-backdrop{display:block;position:fixed;z-index:850;inset:0;border:0;background:#17181280;backdrop-filter:blur(2px)}
 .seller-shell{padding:12px 10px 28px!important}
 .seller-top{min-height:64px;padding:9px 11px!important;margin-bottom:14px!important}
 .seller-menu-toggle,.seller-bell{width:40px;height:40px;flex-basis:40px}
 .seller-sidebar{top:82px;left:10px;bottom:10px;width:min(285px,82vw);transform:translateX(calc(-100% - 18px));box-shadow:0 18px 48px #0003}
 .seller-sidebar.open{transform:translateX(0)}
 .seller-sidebar.closed{transform:translateX(calc(-100% - 18px))}
 .seller-main,.seller-wrap:has(.seller-sidebar.closed) .seller-main{margin-left:0!important}
}

/* Responsive seller workspace: compact navigation, fluid cards and contained tables */
.seller-shell{box-sizing:border-box;width:100%;padding:18px clamp(12px,2.2vw,28px) 44px!important;overflow-x:clip}
.seller-wrap{width:100%;max-width:1600px!important;margin:0 auto;padding:0!important;min-width:0}
.seller-top{width:100%;box-sizing:border-box}
.seller-sidebar{width:232px!important;left:clamp(12px,2vw,28px)!important;padding:12px!important;gap:3px!important}
.seller-sidebar button{min-height:43px!important;padding:9px 10px!important;gap:10px!important;font-size:11px!important}
.seller-sidebar button svg{width:17px;height:17px;flex:0 0 17px}
.seller-sidebar-foot{padding-top:12px}
.seller-back-shop,.seller-signout{min-height:41px;padding:9px 10px;font-size:11px}
.seller-main{width:auto;min-width:0;margin-left:250px!important;display:grid;gap:16px;align-content:start}
.seller-wrap:has(.seller-sidebar.closed) .seller-main{margin-left:0!important}
.seller-main>*{min-width:0;max-width:100%;box-sizing:border-box}
.seller-main>.seller-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.seller-main .seller-stat,.seller-main .seller-panel{min-width:0;max-width:100%;box-sizing:border-box}
.seller-main .seller-stat h2,.seller-main h2,.seller-main h3,.seller-main p,.seller-main td,.seller-main th{overflow-wrap:anywhere}
.seller-main .seller-panel{padding:clamp(16px,1.8vw,24px)}
.seller-main .seller-table{display:block;width:100%;max-width:100%;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch;white-space:normal}
.seller-main .seller-table thead,.seller-main .seller-table tbody{width:max-content;min-width:100%}
.seller-main .seller-table th,.seller-main .seller-table td{min-width:92px;padding:11px 10px;white-space:normal;overflow-wrap:anywhere}
.seller-main .seller-table th:first-child,.seller-main .seller-table td:first-child{min-width:125px}
.seller-main .seller-table td:last-child{min-width:105px}
.seller-main .seller-row{min-width:0}
.seller-main .seller-row>*{min-width:0}
.seller-main .seller-form{max-width:760px}
.seller-main input,.seller-main select,.seller-main textarea{box-sizing:border-box;min-width:0}
.seller-main .seller-grid .seller-stat{overflow-wrap:anywhere}
@media(max-width:1000px){
 .seller-main{margin-left:250px!important}
 .seller-sidebar{width:232px!important}
 .seller-main>.seller-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:760px){
 .seller-shell{padding:12px 10px 28px!important}
 .seller-top{gap:9px;padding:9px 11px!important}
 .seller-main,.seller-wrap:has(.seller-sidebar.closed) .seller-main{margin-left:0!important;gap:12px}
 .seller-main>.seller-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
 .seller-main>.seller-panel{padding:15px 12px}
 .seller-main .seller-stat{padding:13px 11px}
 .seller-main .seller-stat h2{font-size:clamp(17px,5vw,22px)}
 .seller-main .seller-table{min-width:0}
 .seller-main .seller-table th,.seller-main .seller-table td{padding:10px 8px;font-size:10px}
 .seller-main .seller-row{gap:8px}
 .seller-main .seller-row>button{max-width:100%;white-space:normal}
 .seller-main .seller-notice{align-items:flex-start;flex-direction:column}
 .seller-main .seller-notice>button{width:100%}
 .seller-sidebar{top:78px!important;left:10px!important;bottom:10px!important;width:min(270px,84vw)!important;transform:translateX(calc(-100% - 18px))}
 .seller-sidebar.open{transform:translateX(0)}
 .seller-sidebar.closed{transform:translateX(calc(-100% - 18px))}
}
@media(max-width:420px){
 .seller-main>.seller-grid{grid-template-columns:1fr}
 .seller-main .seller-panel{padding:14px 11px}
 .seller-main .seller-table th,.seller-main .seller-table td{min-width:86px}
 .seller-top .seller-brand strong{font-size:15px!important}
}
/* Match the owner workspace's compact floating marketplace navigation */
@media(max-width:760px){
 .seller-sidebar{
  top:84px!important;
  left:12px!important;
  bottom:12px!important;
  width:min(248px,76vw)!important;
  max-width:248px!important;
  padding:18px 12px 18px!important;
  gap:5px!important;
  border:1px solid #51483c!important;
  border-radius:26px!important;
  box-sizing:border-box!important;
  background:#292a24!important;
  box-shadow:0 16px 42px rgba(0,0,0,.28)!important;
 }
 .seller-sidebar button{
  min-height:44px!important;
  padding:10px 11px!important;
  border-radius:10px!important;
  color:#e8e2d7!important;
  background:transparent!important;
 }
 .seller-sidebar button:hover{background:#37352e!important}
 .seller-sidebar button.active{
  background:#49372f!important;
  border-color:#91664f!important;
  color:#fff!important;
 }
 .seller-sidebar-foot{border-top:1px solid #51483c!important;padding-top:14px!important}
 .seller-back-shop{
  border-color:transparent!important;
  background:transparent!important;
  color:#d8b39d!important;
 }
 .seller-signout{
  min-height:48px!important;
  border:1px solid #665044!important;
  border-radius:12px!important;
  background:#382d28!important;
  color:#f0d8ca!important;
 }
 .seller-nav-count{background:#bd805f!important}
}
/* Seller entry experience: clear sign-in / registration choice */
.seller-entry{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(320px,.85fr);gap:clamp(26px,5vw,70px);align-items:center;min-height:500px;padding:clamp(24px,5vw,58px);border:1px solid #dedbd2;border-radius:28px;background:linear-gradient(135deg,#292a24 0%,#34352e 58%,#24251f 100%);color:#f5f3ed;box-shadow:0 24px 70px #292a2418;overflow:hidden;position:relative}
.seller-entry:before{content:'';position:absolute;width:390px;height:390px;border:1px solid #ffffff18;border-radius:50%;right:28%;top:-190px;pointer-events:none}
.seller-entry-copy,.seller-entry-actions{position:relative;z-index:1}
.seller-entry-kicker,.seller-entry-label{display:block;color:#bd805f;font-size:9px;font-weight:800;letter-spacing:2px}
.seller-entry-copy h1{max-width:560px;margin:20px 0;font:500 clamp(34px,5vw,58px)/1.08 'Playfair Display',Georgia,serif;letter-spacing:-1.5px}
.seller-entry-copy h1 em{color:#bd805f;font-style:normal}
.seller-entry-copy>p{max-width:480px;color:#d0ccc2;font-size:13px;line-height:1.9}
.seller-entry-points{display:grid;gap:12px;margin-top:30px;color:#e7e2d7;font-size:11px;font-weight:650}
.seller-entry-actions{padding:28px;border:1px solid #ffffff20;border-radius:22px;background:#f5f3ed;color:#292a24;box-shadow:0 18px 50px #0002}
.seller-entry-label{color:#a65c3d}
.seller-entry-actions h2{margin:13px 0 7px;font:500 25px 'Playfair Display',Georgia,serif}
.seller-entry-actions>p{margin:0 0 20px;color:#777166;font-size:12px;line-height:1.7}
.seller-entry-choice{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;min-height:72px;margin-top:10px;padding:13px 15px;border:1px solid #ded8cc;border-radius:14px;background:#fff;color:#292a24;text-align:left;transition:transform .18s,border-color .18s,background .18s}
.seller-entry-choice:hover{transform:translateY(-2px);border-color:#a65c3d;background:#fcfaf6}
.seller-entry-choice.primary{background:#292a24;border-color:#292a24;color:#f5f3ed}
.seller-entry-choice.primary:hover{background:#3a3b33}
.seller-entry-choice span{display:grid;gap:5px}
.seller-entry-choice strong{font-size:13px}
.seller-entry-choice small{color:#8c8579;font-size:10px;line-height:1.5}
.seller-entry-choice.primary small{color:#d0ccc2}
.seller-entry-back,.seller-auth-back{display:inline-block;margin-top:18px;border:0;background:none;color:#8a5942;font-size:11px;font-weight:750;text-decoration:none;cursor:pointer}
.seller-auth-back{margin:0 0 12px;padding:0}
@media(max-width:760px){.seller-entry{grid-template-columns:1fr;gap:24px;min-height:0;padding:24px 18px;border-radius:22px}.seller-entry-copy h1{font-size:38px}.seller-entry-points{gap:9px;margin-top:20px}.seller-entry-actions{padding:20px;border-radius:17px}}
@media(max-width:420px){.seller-entry-copy h1{font-size:32px}.seller-entry-actions h2{font-size:22px}}
/* Compact capsule header for the seller workspace */
.seller-top{
 width:min(calc(100% - 28px), 980px)!important;
 min-height:72px!important;
 margin:0 auto 22px!important;
 padding:11px 22px!important;
 border-radius:999px!important;
 box-sizing:border-box;
}
@media(max-width:760px){
 .seller-top{
  width:calc(100% - 18px)!important;
  min-height:62px!important;
  margin:0 auto 16px!important;
  padding:8px 13px!important;
  border-radius:999px!important;
 }
 .seller-menu-toggle,.seller-bell{width:38px;height:38px;flex-basis:38px;border-radius:50%}
 .seller-mark{width:38px;height:38px;flex:0 0 38px;border-radius:50%}
 .seller-top .seller-brand{gap:9px}
}


/* Full-height fixed seller navigation drawer */
@media(max-width:760px){
 .seller-sidebar{
  position:fixed!important;top:0!important;bottom:0!important;left:0!important;
  height:100vh;height:100dvh;max-height:none!important;
  width:min(285px,84vw)!important;margin:0!important;
  padding:24px 14px 28px!important;box-sizing:border-box;
  border-radius:0 24px 24px 0!important;
  transform:translateX(calc(-100% - 20px));
  overflow-y:auto!important;overscroll-behavior:contain;
 }
 .seller-sidebar.open{transform:translateX(0)}
 .seller-sidebar.closed{transform:translateX(calc(-100% - 20px))}
 .seller-sidebar-backdrop{position:fixed!important;inset:0!important}
}

/* Seller workspace: cohesive storefront-style website layout */
.seller-shell{padding:0 0 56px!important;background:#f7f5ef!important}
.seller-wrap{max-width:none!important;width:100%!important}
.seller-top{position:relative!important;top:auto!important;margin:0!important;padding:16px clamp(14px,4vw,58px)!important;min-height:88px!important;border:0!important;border-bottom:1px solid #e5dfd4!important;border-radius:0!important;box-shadow:none!important;background:#fffefa!important}
.seller-main{max-width:1480px!important;margin-left:260px!important;margin-right:auto!important;padding:8px clamp(12px,2vw,24px) 30px 0!important;gap:22px!important}
.seller-sidebar{top:112px!important;bottom:22px!important;left:clamp(12px,2vw,28px)!important;border-radius:18px!important}
.seller-main>.seller-panel{padding:28px!important;border:1px solid #e5dfd4!important;border-radius:16px!important;background:#fffefa!important;box-shadow:0 10px 28px #292a2408!important}
.seller-main>.seller-grid{gap:0!important;padding:18px 20px!important;border:1px solid #e5dfd4!important;border-radius:15px!important;background:#fffefa!important}
.seller-main .seller-stat{padding:12px 18px!important;border:0!important;border-right:1px solid #e8e2d8!important;border-radius:0!important;background:transparent!important;box-shadow:none!important}
.seller-main .seller-stat:last-child{border-right:0!important}
.seller-main h2{font-size:clamp(20px,2vw,26px)}
.seller-main .seller-panel h2{margin-bottom:12px}
.seller-main .seller-nav{padding:8px!important;border-radius:12px!important;background:#292a24!important;border-color:#292a24!important}
.seller-main .seller-nav button{color:#e9e4da!important;border-radius:8px!important}
.seller-main .seller-nav button.active{background:#e7b86a!important;color:#292a24!important;border-color:#e7b86a!important}
@media(max-width:760px){
 .seller-shell{padding:0 0 36px!important}
 .seller-top{min-height:72px!important;padding:10px 13px!important;margin:0 0 14px!important}
 .seller-main{margin:0!important;padding:0 12px 24px!important;gap:14px!important}
 .seller-sidebar{top:0!important;bottom:0!important;left:0!important;border-radius:0 22px 22px 0!important}
 .seller-main>.seller-grid{padding:10px!important;gap:0!important}
 .seller-main .seller-stat{padding:11px 8px!important;border-right:0!important;border-bottom:1px solid #e8e2d8!important}
 .seller-main .seller-stat:last-child{border-bottom:0!important}
 .seller-main>.seller-panel{padding:19px 14px!important;border-radius:14px!important}
}


/* Seller pages: consistent website content and data presentation */
.seller-main{min-width:0}
.seller-main .seller-panel{overflow:hidden}
.seller-main .seller-panel h2,.seller-main .seller-panel h3{color:#292a24;font-weight:650;letter-spacing:-.02em}
.seller-main .seller-panel>p.seller-muted{max-width:780px;line-height:1.8}
.seller-main .seller-panel table{width:100%;border-collapse:separate;border-spacing:0 5px}
.seller-main .seller-panel table thead th{padding:13px 12px;background:#f0ede5;color:#655b4e;font-size:10px;letter-spacing:.07em;text-transform:uppercase;text-align:left;white-space:nowrap}
.seller-main .seller-panel table tbody tr{background:#fff}
.seller-main .seller-panel table tbody td{padding:13px 12px;border-top:1px solid #eee9df;border-bottom:1px solid #eee9df;vertical-align:middle;font-size:12px}
.seller-main .seller-panel table tbody td:first-child{border-left:1px solid #eee9df;border-radius:9px 0 0 9px}
.seller-main .seller-panel table tbody td:last-child{border-right:1px solid #eee9df;border-radius:0 9px 9px 0}
.seller-main .seller-panel table tbody tr:hover td{background:#fcf8f1}
.seller-main .seller-panel .seller-btn{border-radius:9px;background:#a65c3d}
.seller-main .seller-panel .seller-btn.light{background:#eeeae1;color:#292a24}
.seller-main .seller-panel .seller-input{border-radius:9px;border-color:#ded8cc;background:#fffefa}
.seller-main .seller-panel .seller-label{font-size:11px;font-weight:700;color:#514b42}
@media(max-width:760px){
 .seller-main .seller-panel{overflow-x:auto}
 .seller-main .seller-panel table{min-width:680px}
}

/* Seller workspace — new dashboard visual system */
.seller-main{max-width:1500px!important;padding-top:10px!important;padding-bottom:52px!important;gap:20px!important}
.seller-workspace-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding:8px 2px 20px;border-bottom:1px solid #e5dfd4}
.seller-workspace-kicker{display:block;color:#a65c3d;font-size:9px;font-weight:800;letter-spacing:1.8px}
.seller-workspace-heading h1{margin:9px 0 6px;color:#292a24;font:500 clamp(27px,3.2vw,40px)/1.1 'Playfair Display',Georgia,serif;letter-spacing:-.8px}
.seller-workspace-heading p{margin:0;color:#777166;font-size:12px;line-height:1.7}
.seller-workspace-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap}
.seller-workspace-approved{display:inline-flex;align-items:center;gap:7px;padding:8px 10px;border:1px solid #d7e3d2;border-radius:99px;background:#f1f6ee;color:#426144;font-size:9px;font-weight:800;letter-spacing:.5px;white-space:nowrap}
.seller-workspace-approved i{width:6px;height:6px;border-radius:50%;background:#5c8c61}
.seller-workspace-actions>a,.seller-workspace-actions>button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:38px;padding:9px 12px;border:1px solid #ded8cc;border-radius:7px;background:#fffefa;color:#514b42;text-decoration:none;font-size:10px;font-weight:750;white-space:nowrap}
.seller-workspace-actions>button{border-color:#292a24;background:#292a24;color:#fff;cursor:pointer}
.seller-quick-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.seller-quick-stats>div{display:grid;gap:7px;min-width:0;padding:16px 18px;border:1px solid #e5dfd4;border-radius:12px;background:#fffefa}
.seller-quick-stats span{color:#857b6c;font-size:8px;font-weight:800;letter-spacing:1.1px}
.seller-quick-stats strong{color:#292a24;font:500 27px/1 'Playfair Display',Georgia,serif}
.seller-quick-stats small{color:#888174;font-size:10px;line-height:1.45}
.seller-main>.seller-grid{border-radius:12px!important;background:#fffefa!important}
.seller-main>.seller-panel{border-radius:12px!important}
@media(max-width:1050px){.seller-workspace-heading{align-items:flex-start;flex-direction:column}.seller-workspace-actions{justify-content:flex-start}.seller-quick-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){
 .seller-main{padding-top:0!important}
 .seller-workspace-heading{gap:13px;padding:4px 0 16px}
 .seller-workspace-heading h1{font-size:29px}
 .seller-workspace-actions{width:100%;gap:7px}
 .seller-workspace-approved{margin-right:auto}
 .seller-workspace-actions>a,.seller-workspace-actions>button{flex:1}
 .seller-quick-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 .seller-quick-stats>div{padding:13px 12px}
 .seller-quick-stats strong{font-size:23px}
}
@media(max-width:380px){.seller-quick-stats{grid-template-columns:1fr}.seller-workspace-actions{align-items:stretch}.seller-workspace-approved{width:100%;justify-content:center}}

`}
</style><div className="seller-wrap">
 <header className="seller-top">{session?.user&&data?.seller?.status==='approved'&&<button className="seller-menu-toggle" type="button" aria-label={sidebarOpen?'Collapse navigation':'Open navigation'} aria-expanded={sidebarOpen} aria-controls="seller-sidebar" onClick={()=>setSidebarOpen(v=>!v)}>{sidebarOpen?<X size={19}/>:<Menu size={19}/>}</button>}<div className="seller-brand"><div className="seller-mark"><Store size={23}/></div><div><strong style={{fontSize:19}}>Shoeshop Marketplace</strong><div className="seller-muted">Seller workspace</div></div></div>{session?.user&&data?.seller?.status==='approved'&&<><a className="seller-bell" href={'/shop/'+data.seller.store_slug} target="_blank" rel="noreferrer" aria-label="View public storefront" title="View public storefront"><Store size={18}/></a><button className="seller-bell" type="button" aria-label="Open notifications" onClick={()=>{setTab('notifications');if(window.innerWidth<=760)setSidebarOpen(false)}}><Bell size={19}/>{Number(data?.unread_notifications)>0&&<span>{Number(data.unread_notifications)>9?'9+':data.unread_notifications}</span>}</button></>}</header>
 {session?.user&&data?.seller?.status==='approved'&&sidebarOpen&&<button className="seller-sidebar-backdrop" type="button" aria-label="Close navigation" onClick={()=>setSidebarOpen(false)}/>}
 {error&&<div className="seller-alert">{error}</div>}{notice&&<div className="seller-success">{notice}</div>}
 {!session?.user?(mode==='choice'?<section className="seller-entry">
 <div className="seller-entry-copy"><span className="seller-entry-kicker">SHOESHOP SELLER NETWORK</span><h1>Bring your footwear business to <em>ShoeShop.</em></h1><p>Manage your shop, publish products under an active subscription without repeated product reviews, and receive customer payments directly.</p><div className="seller-entry-points"><span>✓ No sales commission</span><span>✓ You receive customer payments directly</span><span>✓ Manage your own stock and orders</span></div></div>
 <div className="seller-entry-actions"><div className="seller-entry-label">WELCOME TO THE MARKETPLACE</div><h2>How would you like to continue?</h2><p>Choose an option to access your seller workspace.</p><button type="button" className="seller-entry-choice primary" onClick={()=>setMode('login')}><span><strong>Sign in</strong><small>Already have a ShoeShop account?</small></span><ArrowRight size={19}/></button><button type="button" className="seller-entry-choice" onClick={()=>setMode('register')}><span><strong>Create an account</strong><small>New to ShoeShop? Set up your seller account.</small></span><ArrowRight size={19}/></button><a className="seller-entry-back" href="/">← Back to ShoeShop</a></div>
 </section>:<section className="seller-panel seller-form"><button type="button" className="seller-auth-back" onClick={()=>setMode('choice')}>← Back to options</button><h2>{mode==='register'?'Create your ShoeShop seller account':'Sign in to sell'}</h2><p className="seller-muted">You need a customer account to apply as a marketplace seller.</p><form onSubmit={mode==='register'?signUp:signIn}>
 {mode==='register'&&<><label className="seller-label">Your full name<input className="seller-input" value={name} onChange={e=>setName(e.target.value)} required/></label><label className="seller-label">Shop / business name<input className="seller-input" value={shopName} onChange={e=>setShopName(e.target.value)} placeholder="Name customers will see" required/></label><label className="seller-label">Business contact phone<input className="seller-input" value={phone} onChange={e=>setPhone(e.target.value)} required placeholder="07XX XXX XXX"/></label><h3>Customer payment details</h3><p className="seller-muted">Add at least one payment method. The administrator reviews these with your seller application.</p><label className="seller-label">M-Pesa Send Money<input className="seller-input" value={paymentDraft.mpesa_number} onChange={e=>setPaymentDraft(p=>({...p,mpesa_number:e.target.value}))}/></label><label className="seller-label">Pochi la Biashara<input className="seller-input" value={paymentDraft.pochi_number} onChange={e=>setPaymentDraft(p=>({...p,pochi_number:e.target.value}))}/></label><label className="seller-label">Buy Goods Till<input className="seller-input" value={paymentDraft.till_number} onChange={e=>setPaymentDraft(p=>({...p,till_number:e.target.value}))}/></label><label className="seller-label">Paybill number<input className="seller-input" value={paymentDraft.paybill_number} onChange={e=>setPaymentDraft(p=>({...p,paybill_number:e.target.value}))}/></label><label className="seller-label">Paybill account number<input className="seller-input" value={paymentDraft.paybill_account} onChange={e=>setPaymentDraft(p=>({...p,paybill_account:e.target.value}))}/></label><label className="seller-label">Account / recipient name<input className="seller-input" value={paymentDraft.account_name} onChange={e=>setPaymentDraft(p=>({...p,account_name:e.target.value}))}/></label><label className="seller-label">Bank name (optional)<input className="seller-input" value={paymentDraft.bank_name} onChange={e=>setPaymentDraft(p=>({...p,bank_name:e.target.value}))}/></label><label className="seller-label">Bank account number (optional)<input className="seller-input" value={paymentDraft.bank_account} onChange={e=>setPaymentDraft(p=>({...p,bank_account:e.target.value}))}/></label><label className="seller-label">Payment instructions<textarea className="seller-input" rows="2" value={paymentDraft.instructions} onChange={e=>setPaymentDraft(p=>({...p,instructions:e.target.value}))}/></label><label className="seller-label">About your shop<textarea className="seller-input" rows="3" value={bio} onChange={e=>setBio(e.target.value)}/></label><label className="seller-label"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> I accept the Seller Terms and direct seller payment arrangement.</label><div className="seller-muted">{terms}</div></>}
 <label className="seller-label">Email<input className="seller-input" type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
 <label className="seller-label">Password<div className="seller-password-field"><input className="seller-input" type={showPassword?'text':'password'} minLength="8" value={password} onChange={e=>setPassword(e.target.value)} required/><button type="button" className="seller-password-toggle" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
 <button className="seller-btn" disabled={busy||(mode==='register'&&!accepted)}>{busy?'Please wait…':mode==='register'?'Create ShoeShop seller account':'Sign in'}</button></form><p className="seller-muted">{mode==='register'?'Already registered?':'New to Shoeshop?'} <button className="seller-btn light" onClick={()=>setMode(mode==='register'?'login':'register')}>{mode==='register'?'Sign in':'Create account'}</button></p></section>)
 :!data?.seller?<section className="seller-panel seller-form"><h2>Apply to become a seller</h2><p className="seller-muted">Your seller account is reviewed once by ShoeShop. After account approval, an active subscription lets your new products go live automatically without a second product-by-product review.</p><form onSubmit={submitSeller}><label className="seller-label">Shop / seller display name<input className="seller-input" value={name} onChange={e=>setName(e.target.value)} required/></label><label className="seller-label">Contact phone<input className="seller-input" value={phone} onChange={e=>setPhone(e.target.value)} required/></label><h3 style={{marginTop:20}}>Customer payment details</h3><p className="seller-muted">Add at least one payment method. These details are reviewed with your seller application and shown to customers only after approval.</p>
 <label className="seller-label">M-Pesa Send Money number<input className="seller-input" value={paymentDraft.mpesa_number} onChange={e=>setPaymentDraft(p=>({...p,mpesa_number:e.target.value}))} placeholder="07XX XXX XXX"/></label>
 <label className="seller-label">Pochi la Biashara number<input className="seller-input" value={paymentDraft.pochi_number} onChange={e=>setPaymentDraft(p=>({...p,pochi_number:e.target.value}))} placeholder="07XX XXX XXX"/></label>
 <label className="seller-label">Buy Goods Till number<input className="seller-input" value={paymentDraft.till_number} onChange={e=>setPaymentDraft(p=>({...p,till_number:e.target.value}))} placeholder="Till number"/></label>
 <label className="seller-label">Paybill number<input className="seller-input" value={paymentDraft.paybill_number} onChange={e=>setPaymentDraft(p=>({...p,paybill_number:e.target.value}))} placeholder="Paybill number"/></label>
 <label className="seller-label">Paybill account number<input className="seller-input" value={paymentDraft.paybill_account} onChange={e=>setPaymentDraft(p=>({...p,paybill_account:e.target.value}))} placeholder="Account number"/></label>
 <label className="seller-label">Account / recipient name<input className="seller-input" value={paymentDraft.account_name} onChange={e=>setPaymentDraft(p=>({...p,account_name:e.target.value}))} placeholder="Name customers should verify"/></label>
 <label className="seller-label">Bank name (optional)<input className="seller-input" value={paymentDraft.bank_name} onChange={e=>setPaymentDraft(p=>({...p,bank_name:e.target.value}))}/></label>
 <label className="seller-label">Bank account number (optional)<input className="seller-input" value={paymentDraft.bank_account} onChange={e=>setPaymentDraft(p=>({...p,bank_account:e.target.value}))}/></label>
 <label className="seller-label">Payment instructions<textarea className="seller-input" rows="2" value={paymentDraft.instructions} onChange={e=>setPaymentDraft(p=>({...p,instructions:e.target.value}))}/></label><label className="seller-label">Email<input className="seller-input" type="email" value={email||session.user.email||''} onChange={e=>setEmail(e.target.value)}/></label><label className="seller-label">About your shop<textarea className="seller-input" rows="3" value={bio} onChange={e=>setBio(e.target.value)}/></label><label className="seller-label"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> I accept the Seller Terms and direct seller payment arrangement.</label><div className="seller-muted">{terms}</div><button className="seller-btn" disabled={busy||!accepted}>Submit seller application</button></form></section>
 :<><section className="seller-panel"><div className="seller-row" style={{justifyContent:'space-between'}}><div><h2 style={{margin:'0 0 5px'}}>{data.seller.display_name}</h2><span className="seller-muted">Seller account · {data.seller.phone}</span></div><span className={'seller-pill '+(data.seller.status==='approved'?'ok':'')}>{data.seller.status}</span></div>{data.seller.status!=='approved'&&<div className="seller-alert">Your seller application is {data.seller.status}. Listing tools unlock after administrator approval.</div>}</section>
 {data.seller.status==='approved'&&<><nav id="seller-sidebar" className={'seller-nav seller-sidebar '+(sidebarOpen?'open':'closed')} aria-label="Seller navigation">{[['overview','Overview'],['analytics','Analytics'],['profile','Business profile'],['account','Account settings'],['orders','My orders'],['messages','Messages'],['campaigns','Campaigns'],['reviews','Customer reviews'],['notifications','Notifications'],['products','My products'],['advertising','Listing plans & payments'],['reports','Reports'],['receipt-settings','Receipt design']].map(([key,label])=><button type="button" aria-current={tab===key?'page':undefined} className={tab===key?'active':''} onClick={()=>{setTab(key);if(window.innerWidth<=760)setSidebarOpen(false)}} key={key}>{key==='overview'&&<LayoutDashboard size={17}/>}{key==='notifications'&&<Bell size={17}/>}{label}{key==='notifications'&&Number(data.unread_notifications)>0&&<span className="seller-nav-count">{data.unread_notifications}</span>}{key==='messages'&&Number(data.unread_messages)>0&&<span className="seller-nav-count">{data.unread_messages}</span>}</button>)}<div className="seller-sidebar-foot"><a href="/" className="seller-back-shop"><Store size={16}/>Back to shop</a><button type="button" onClick={signOut} className="seller-signout"><LogOut size={16}/>Sign out</button></div></nav><div className="seller-main">
 <div className="seller-workspace-heading">
  <div>
   <span className="seller-workspace-kicker">SHOESHOP SELLER WORKSPACE / {(tab||'overview').replaceAll('-',' ').toUpperCase()}</span>
   <h1>{{overview:'Your business, at a glance',analytics:'Seller analytics',profile:'Business profile',account:'Account settings',orders:'Orders & fulfilment',messages:'Customer messages',campaigns:'Flash deals & campaigns',reviews:'Customer reviews',notifications:'Notifications',products:'Product catalogue',advertising:'Listing plans & payments',reports:'Sales & reports','receipt-settings':'Receipt design'}[tab]||'Seller workspace'}</h1>
   <p>Manage your footwear business, keep listings accurate and serve customers with confidence.</p>
  </div>
  <div className="seller-workspace-actions">
   <span className="seller-workspace-approved"><i/> APPROVED SELLER</span>
   <a href="/" target="_blank" rel="noreferrer">View storefront <ArrowRight size={14}/></a>
   <button type="button" onClick={()=>setTab('advertising')}>Add a product <PlusCircle size={15}/></button>
  </div>
 </div>
 {tab==='overview'&&<div className="seller-quick-stats">
  <div><span>PRODUCTS IN CATALOGUE</span><strong>{(data.products||[]).length}</strong><small>All submitted listings</small></div>
  <div><span>LIVE LISTINGS</span><strong>{(data.products||[]).filter(p=>p.listing_status==='approved').length}</strong><small>Approved for customers</small></div>
  <div><span>SELLER ORDERS</span><strong>{(data.orders||[]).length}</strong><small>Orders containing your products</small></div>
  <div><span>UNREAD UPDATES</span><strong>{Number(data.unread_notifications)||0}</strong><small>Reviews, payments and orders</small></div>
 </div>}
 {tab==='account'&&<><section className="seller-panel seller-form"><h3>Account settings</h3><p className="seller-muted">These details belong to your personal sign-in account. Your public shop name and business contact email remain separate under Business profile.</p><form onSubmit={saveAccountIdentity}><div className="seller-account-avatar">{accountImage?<img src={accountImage} alt="Your profile"/>:<div className="seller-account-avatar-empty">Profile photo</div>}<label className="seller-label">Profile photo<input className="seller-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Choose a PNG, JPG or WebP image under 5 MB.');const url=URL.createObjectURL(file),img=new Image();img.src=url;await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject});const scale=Math.min(1,600/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.78));if(!blob||blob.size>180*1024)throw new Error('Choose a simpler image that compresses below 180 KB.');const reader=new FileReader();reader.onload=()=>setAccountImage(String(reader.result||''));reader.readAsDataURL(blob)}catch(error){setAccountError(error.message||'Could not read that image.')}e.target.value=''}}/></label></div><label className="seller-label">Personal display name<input className="seller-input" required minLength="2" maxLength="120" value={accountName} onChange={e=>setAccountName(e.target.value)}/></label><label className="seller-label">Sign-in email<input className="seller-input" type="email" value={session?.user?.email||''} readOnly/></label><p className="seller-muted">Email changes are not currently supported by the connected authentication profile API. This does not affect your separate business email.</p><button className="seller-btn" disabled={busy}>{busy?'Saving…':'Save account profile'}</button></form></section><section className="seller-panel seller-form"><h3>Change sign-in password</h3><form onSubmit={changeAccountPassword}><label className="seller-label">Current password<input className="seller-input" type={showAccountPasswords?'text':'password'} autoComplete="current-password" required value={accountCurrentPassword} onChange={e=>setAccountCurrentPassword(e.target.value)}/></label><label className="seller-label">New password<input className="seller-input" type={showAccountPasswords?'text':'password'} autoComplete="new-password" minLength="8" required value={accountNewPassword} onChange={e=>setAccountNewPassword(e.target.value)}/></label><label className="seller-label">Confirm new password<input className="seller-input" type={showAccountPasswords?'text':'password'} autoComplete="new-password" minLength="8" required value={accountConfirmPassword} onChange={e=>setAccountConfirmPassword(e.target.value)}/></label><label className="seller-label"><input type="checkbox" checked={showAccountPasswords} onChange={e=>setShowAccountPasswords(e.target.checked)}/> Show passwords</label><button className="seller-btn" disabled={busy}>{busy?'Updating…':'Change password'}</button></form></section>{accountError&&<p className="seller-error" role="alert">{accountError}</p>}{accountNotice&&<p className="seller-success" role="status">{accountNotice}</p>}</>}
 {tab==='profile'&&<section className="seller-panel seller-form"><h3>Business profile</h3><p className="seller-muted">Keep your public shop name and customer contact details up to date. Changes to these details do not change product ownership or order history.</p><form onSubmit={saveProfile}><label className="seller-label">Shop / business name<input className="seller-input" maxLength="120" value={profileDraft.display_name} onChange={e=>setProfileDraft(p=>({...p,display_name:e.target.value}))} required/></label><label className="seller-label">Contact phone<input className="seller-input" maxLength="30" value={profileDraft.phone} onChange={e=>setProfileDraft(p=>({...p,phone:e.target.value}))} required/></label><h4 style={{marginTop:18}}>Customer payment methods</h4><p className="seller-muted">Changes are sent to the administrator for review. Your currently approved details remain visible until the new details are approved.</p>
 <label className="seller-label">M-Pesa Send Money number<input className="seller-input" value={profileDraft.payment_details?.mpesa_number||''} onChange={e=>setProfileDraft(p=>({...p,payment_details:{...p.payment_details,mpesa_number:e.target.value}}))}/></label><label className="seller-label">Pochi la Biashara number<input className="seller-input" value={profileDraft.payment_details?.pochi_number||''} onChange={e=>setProfileDraft(p=>({...p,payment_details:{...p.payment_details,pochi_number:e.target.value}}))}/></label><label className="seller-label">Buy Goods Till number<input className="seller-input" value={profileDraft.payment_details?.till_number||''} onChange={e=>setProfileDraft(p=>({...p,payment_details:{...p.payment_details,till_number:e.target.value}}))}/></label><label className="seller-label">Paybill number<input className="seller-input" value={profileDraft.payment_details?.paybill_number||''} onChange={e=>setProfileDraft(p=>({...p,payment_details:{...p.payment_details,paybill_number:e.target.value}}))}/></label><label className="seller-label">Paybill account number<input className="seller-input" value={profileDraft.payment_details?.paybill_account||''} onChange={e=>setProfileDraft(p=>({...p,payment_details:{...p.payment_details,paybill_account:e.target.value}}))}/></label><label className="seller-label">Account / recipient name<input className="seller-input" value={profileDraft.payment_details?.account_name||''} onChange={e=>setProfileDraft(p=>({...p,payment_details:{...p.payment_details,account_name:e.target.value}}))}/></label><label className="seller-label">Bank name (optional)<input className="seller-input" value={profileDraft.payment_details?.bank_name||''} onChange={e=>setProfileDraft(p=>({...p,payment_details:{...p.payment_details,bank_name:e.target.value}}))}/></label><label className="seller-label">Bank account number (optional)<input className="seller-input" value={profileDraft.payment_details?.bank_account||''} onChange={e=>setProfileDraft(p=>({...p,payment_details:{...p.payment_details,bank_account:e.target.value}}))}/></label><label className="seller-label">Payment instructions<textarea className="seller-input" rows="2" value={profileDraft.payment_details?.instructions||''} onChange={e=>setProfileDraft(p=>({...p,payment_details:{...p.payment_details,instructions:e.target.value}}))}/> </label>
 {data.seller.payment_details_status&&<div className={'seller-payment-review '+((data.seller.pending_payment_details&&Object.keys(data.seller.pending_payment_details).length)?'pending':String(data.seller.payment_details_status).toLowerCase())} role="status" aria-live="polite">{data.seller.pending_payment_details&&Object.keys(data.seller.pending_payment_details).length>0?<><strong>Replacement payment details: awaiting review</strong>{data.seller.payment_details&&Object.keys(data.seller.payment_details).length>0?<p>Your previously approved payment destination remains active for customers until the administrator approves the replacement.</p>:<p>This is your first payment setup. Customers will not see payment instructions until the administrator approves these details.</p>}</>:<><strong>Payment details: {String(data.seller.payment_details_status).replaceAll('_',' ')}</strong>{data.seller.payment_details_status==='approved'?<p>Your payment destination is approved and may be shown to customers at checkout.</p>:<p>Your payment details were not approved. Correct them below and save again to request a fresh review.</p>}</>}{data.seller.payment_details&&Object.keys(data.seller.payment_details).length>0&&<small>Currently approved recipient: {data.seller.payment_details.account_name||'As registered with your payment provider'}{data.seller.payment_details.mpesa_number?' · '+data.seller.payment_details.mpesa_number:''}{data.seller.payment_details.till_number?' · Till '+data.seller.payment_details.till_number:''}{data.seller.payment_details.paybill_number?' · Paybill '+data.seller.payment_details.paybill_number:''}</small>}</div>}<label className="seller-label">Business email<input className="seller-input" type="email" maxLength="180" value={profileDraft.email} onChange={e=>setProfileDraft(p=>({...p,email:e.target.value}))}/></label><label className="seller-label">About your shop<textarea className="seller-input" rows="4" maxLength="1000" value={profileDraft.bio} onChange={e=>setProfileDraft(p=>({...p,bio:e.target.value}))}/></label><button className="seller-btn" disabled={busy}>{busy?'Saving…':'Save business profile'}</button></form></section>}
 {tab==='analytics'&&<SellerAnalytics data={data} money={money}/>}
 {tab==='overview'&&<><div className="seller-grid"><div className="seller-stat"><div className="seller-muted">Gross seller sales</div><h2>{money(data.earnings?.gross_sales_kes)}</h2></div><div className="seller-stat"><div className="seller-muted">Paid sales</div><h2>{money(data.earnings?.paid_sales_kes)}</h2></div><div className="seller-stat"><div className="seller-muted">Awaiting payment confirmation</div><h2>{money(data.earnings?.awaiting_payment_kes)}</h2></div></div><section className="seller-panel" style={{marginTop:16}}><h3>How your sales work</h3><p className="seller-muted">Customers pay using your approved payment methods. Confirm each payment only after checking your M-Pesa account and recording the transaction reference. ShoeShop does not collect your product-sale money or deduct commission. Your listing subscription is a separate payment to ShoeShop.</p><button className="seller-btn" onClick={()=>setTab('advertising')}>List a product</button></section></>}
 {tab==='orders'&&<section className="seller-panel"><h3>Orders containing your products</h3><p className="seller-muted">Customers pay you directly. Check your M-Pesa account before recording a payment reference. You manage fulfilment for your products; ShoeShop does not collect or pay out these sales.</p>{(data.orders||[]).map(o=><article className="seller-stat" key={o.id} style={{marginBottom:12}}><div className="seller-row" style={{justifyContent:'space-between'}}><strong>{o.order_number}</strong><span className="seller-pill">{o.seller_status}</span></div><div className="seller-muted">{new Date(o.order_created_at).toLocaleString('en-KE')} · Customer: {o.customer_name} · {o.phone}</div><p className="seller-muted">Delivery: {o.delivery_location}</p>{o.items.map((item,i)=><div key={i} className="seller-row" style={{justifyContent:'space-between'}}><span>{item.name} × {item.quantity}{item.size?' · '+item.size:''}{item.color?' · '+item.color:''}</span><strong>{money(item.lineTotal)}</strong></div>)}<div className="seller-row" style={{justifyContent:'space-between',marginTop:10}}><strong>Your order subtotal: {money(o.gross_sales_kes)}</strong><span className="seller-pill">{o.payment_status==='paid'?'Payment confirmed':'Awaiting payment'}</span></div>{o.payment_reference&&<p className="seller-muted">M-Pesa reference: {o.payment_reference}</p>}{o.payment_status!=='paid'&&o.seller_status!=='pending'&&<p className="seller-alert">Confirm the customer's payment before preparing or delivering this order. Cancellation is available only before payment is confirmed.</p>}{o.payment_status==='paid'&&<p className="seller-muted">Payment is confirmed. To cancel or arrange a refund, contact ShoeShop support so the paid order and customer record remain consistent.</p>}{o.payment_status!=='paid'&&<div className="seller-row" style={{marginTop:10,alignItems:'end'}}><label className="seller-label" style={{flex:1}}>Customer M-Pesa transaction reference<input className="seller-input" value={paymentRefs[o.id]||''} onChange={e=>setPaymentRefs(current=>({...current,[o.id]:e.target.value}))} placeholder="Enter the code from your M-Pesa account"/></label><button className="seller-btn" disabled={busy||String(paymentRefs[o.id]||'').trim().length<6} onClick={()=>confirmSellerPayment(o)}>Confirm payment received</button></div>}<div className="seller-row" style={{marginTop:10}}><button className="seller-btn light" onClick={()=>setSelectedReceipt(o)}>View 80mm receipt</button>{o.seller_status==='pending'&&<button className="seller-btn" disabled={busy||o.payment_status!=='paid'} onClick={()=>updateSellerOrder(o,'accepted')}>Accept paid order</button>}{o.seller_status==='accepted'&&<button className="seller-btn" disabled={busy||o.payment_status!=='paid'} onClick={()=>updateSellerOrder(o,'preparing')}>Start preparing</button>}{o.seller_status==='preparing'&&<button className="seller-btn" disabled={busy||o.payment_status!=='paid'} onClick={()=>updateSellerOrder(o,'ready')}>Mark ready</button>}{o.seller_status==='ready'&&<button className="seller-btn" disabled={busy||o.payment_status!=='paid'} onClick={()=>updateSellerOrder(o,'delivered')}>Confirm delivery</button>}{['pending','accepted','preparing','ready'].includes(o.seller_status)&&<button className="seller-btn light" disabled={busy||o.payment_status==='paid'} onClick={()=>updateSellerOrder(o,'cancelled')}>Cancel seller fulfilment</button>}{o.seller_status==='delivered'&&<span className="seller-muted">Delivered.</span>}</div></article>)}{!data.orders?.length&&<p className="seller-muted">No orders have been placed for your products yet.</p>}</section>}{tab==='messages'&&<section className="seller-panel"><div className="seller-row" style={{justifyContent:'space-between'}}><div><h3>Customer messages</h3><p className="seller-muted">Answer product questions and coordinate details with customers. Keep all messages tied to the relevant shoe listing.</p></div><button className="seller-btn light" onClick={()=>loadSellerMessages().catch(e=>setError(e.message))}>Refresh</button></div><div className="seller-message-inbox">{(messageThreads||[]).map(thread=><button type="button" key={thread.id} className={'seller-message-thread-item '+(activeMessageThread?.id===thread.id?'active':'')} onClick={async()=>{setActiveMessageThread(thread);try{await loadSellerMessages(thread.id);await loadSellerMessages()}catch(e){setError(e.message)}}}><strong>{thread.product_name}</strong><span>{thread.last_message||'Conversation started'}</span><small>{new Date(thread.last_message_at).toLocaleString('en-KE')}</small>{Number(thread.unread_count)>0&&<b>{thread.unread_count} new</b>}</button>)}{!messageThreads.length&&<p className="seller-muted">No customer conversations yet. Questions about your products will appear here.</p>}</div>{activeMessageThread&&<div className="seller-message-conversation"><h4>{activeMessageThread.product_name} · {activeMessageThread.status||"open"}</h4><div className="seller-row" style={{marginBottom:10}}>{activeMessageThread.status!=="closed"&&activeMessageThread.status!=="escalated"&&<button type="button" className="seller-btn light" disabled={busy} onClick={()=>sellerConversationAction("close",activeMessageThread)}>Close conversation</button>}{activeMessageThread.status==="closed"&&<button type="button" className="seller-btn light" disabled={busy} onClick={()=>sellerConversationAction("reopen",activeMessageThread)}>Reopen conversation</button>}{activeMessageThread.status==="escalated"&&<span className="seller-pill">Escalated to ShoeShop support</span>}</div>{activeMessageThread.escalation_reason&&<p className="seller-alert">Support escalation: {activeMessageThread.escalation_reason}</p>}<div className="seller-message-thread">{sellerMessages.map(m=><div key={m.id} className={'seller-message-bubble '+(m.sender_role==='seller'?'mine':'theirs')}><span>{m.sender_role==='seller'?'You':m.sender_role==='admin'?'ShoeShop support':'Customer'}</span><p>{m.body}</p><small>{new Date(m.created_at).toLocaleString('en-KE')}</small></div>)}</div><form onSubmit={sendSellerReply}><textarea className="seller-input" rows={3} maxLength={2000} value={sellerMessageDraft} disabled={activeMessageThread.status==="closed"} onChange={event=>setSellerMessageDraft(event.target.value)} placeholder={activeMessageThread.status==="closed"?"This conversation is closed. Reopen it to reply.":"Write a helpful reply…"}/><button className="seller-btn" disabled={busy||!sellerMessageDraft.trim()||activeMessageThread.status==="closed"}>{busy?"Sending…":"Send reply"}</button></form></div>}</section>}<SellerCampaigns tab={tab} data={data} api={api} refresh={refresh} setBusy={setBusy} setNotice={setNotice} setError={setError} money={money}/><SellerReviews tab={tab} data={data} api={api} refresh={refresh} busy={busy} setBusy={setBusy} setNotice={setNotice} setError={setError}/>{tab==='notifications'&&<section className="seller-panel"><div className="seller-row" style={{justifyContent:'space-between'}}><div><h3 style={{marginBottom:4}}>Notifications</h3><p className="seller-muted">Updates about your orders, product reviews, listing payments and withdrawals.</p></div><div className="seller-row" style={{gap:7}}><button className="seller-btn light" disabled={busy||!Number(data.unread_notifications)} onClick={markAllNotificationsRead}><CheckCheck size={14} style={{verticalAlign:'middle',marginRight:5}}/>Mark all read</button><button className="seller-btn light" disabled={busy||!(data.notifications||[]).some(n=>n.read_at)} onClick={clearReadNotifications}>Clear read</button></div></div>{(data.notifications||[]).map(n=><article className={'seller-notice '+(!n.read_at?'unread':'')} key={n.id}><div className="seller-row" style={{alignItems:'flex-start',flexWrap:'nowrap'}}><div className="seller-notice-icon"><Bell size={17}/></div><div><strong>{n.title}</strong><p>{n.message}</p><time>{new Date(n.created_at).toLocaleString('en-KE')}</time></div></div><div className="seller-row"><button className="seller-btn light" disabled={busy} onClick={()=>markNotificationRead(n)}>{n.read_at?'Mark unread':'Mark read'}</button><button className="seller-btn light" disabled={busy} onClick={()=>clearNotification(n)}>Clear</button></div></article>)}{!data.notifications?.length&&<p className="seller-muted">You have no notifications yet. New marketplace activity will appear here.</p>}</section>}{tab==='products'&&<section className="seller-panel"><div className="seller-row" style={{justifyContent:'space-between'}}><h3>My product listings</h3><button className="seller-btn light" onClick={()=>setTab('advertising')}>Get listing package</button></div><p className="seller-muted">Search your catalogue, tap any product row to open its editor, or export the filtered inventory for offline management.</p>{lowStockItems.length>0&&<div className="seller-stock-alert" role="status"><div><strong>{lowStockItems.filter(x=>x.quantity===0).length} out of stock · {lowStockItems.filter(x=>x.quantity>0).length} running low</strong><p>{lowStockItems.slice(0,3).map(x=>x.product+(x.size?' · '+x.size:'')+(x.color?' / '+x.color:'')+' ('+x.quantity+')').join(' · ')}{lowStockItems.length>3?' · +'+(lowStockItems.length-3)+' more':''}</p></div><button type="button" className="seller-btn light" onClick={()=>setTab('notifications')}>View alerts</button></div>}<div className="seller-row" style={{alignItems:'end',gap:10,flexWrap:'wrap'}}><label className="seller-label" style={{flex:'1 1 260px'}}>Search products<input className="seller-input" type="search" value={productQuery} onChange={e=>setProductQuery(e.target.value)} placeholder="Name, category, size, colour or review note"/></label><label className="seller-label" style={{minWidth:170}}>Listing status<select className="seller-input" value={productStatusFilter} onChange={e=>setProductStatusFilter(e.target.value)}><option value="all">All statuses</option>{['pending_review','approved','rejected'].map(x=><option key={x} value={x}>{x.replaceAll('_',' ')}</option>)}</select></label><button type="button" className="seller-btn light" onClick={exportSellerProducts}>Export CSV</button></div><div className="seller-muted" style={{marginBottom:8}}>{visibleSellerProducts.length} of {(data.products||[]).length} products</div><table className="seller-table"><thead><tr><th>Product</th><th>Price / stock</th><th>Listing status</th><th>Review note</th><th>Manage</th></tr></thead><tbody>{visibleSellerProducts.map(p=><tr key={p.id} onClick={()=>beginProductEdit(p)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();beginProductEdit(p)}}} tabIndex={0} title={'Open '+p.name+' for editing'} style={{cursor:'pointer'}}><td>{p.name}<div className="seller-muted">{p.category}</div></td><td>{money(p.price_kes)}<div className="seller-muted">{p.variants?.length?(p.variants.reduce((total,v)=>total+Number(v.stock_quantity||0),0)+' pairs available across '+p.variants.length+' size/colour options'):(p.stock_quantity==null?'Made to order · stock not tracked':p.stock_quantity+' pairs available')} {(p.variants?.some(v=>Number(v.stock_quantity)<=5)||(p.stock_quantity!=null&&Number(p.stock_quantity)<=5))&&<span className={'seller-stock-pill '+((p.variants?.length?p.variants.every(v=>Number(v.stock_quantity)<=0):Number(p.stock_quantity)===0)?'empty':'low')}>{(p.variants?.length?p.variants.every(v=>Number(v.stock_quantity)<=0):Number(p.stock_quantity)===0)?'Out of stock':'Low stock'}</span>}</div></td><td><span className="seller-pill">{p.listing_status}</span></td><td>{p.listing_review_note||'—'}</td><td><button className="seller-btn light" onClick={e=>{e.stopPropagation();beginProductEdit(p)}}>Edit listing</button> <button type="button" className="seller-btn light" disabled={busy} onClick={e=>{e.stopPropagation();removeSellerProduct(p)}}>Remove listing</button></td></tr>)}</tbody></table>{!data.products?.length&&<p className="seller-muted">No products submitted yet.</p>}{data.products?.length>0&&visibleSellerProducts.length===0&&<p className="seller-muted">No products match this search or status filter.</p>}{editingProduct&&editDraft&&<div className="seller-stat seller-product-edit-modal" style={{position:'fixed',zIndex:1300,top:'4vh',left:'50%',transform:'translateX(-50%)',width:'min(760px,94vw)',maxHeight:'92vh',overflowY:'auto',margin:0,boxShadow:'0 0 0 100vmax rgba(30,25,20,.48),0 24px 80px #0004'}}><div className="seller-row" style={{justifyContent:'space-between'}}><h3>Edit product</h3><button type="button" className="seller-btn light" onClick={()=>{setEditingProduct(null);setEditDraft(null)}}>Close</button></div><form className="seller-form" onSubmit={saveProductEdit}><label className="seller-label">Product name<input className="seller-input" maxLength="140" required value={editDraft.name} onChange={e=>setEditDraft(d=>({...d,name:e.target.value}))}/></label><label className="seller-label">Category<input className="seller-input" maxLength="60" required value={editDraft.category} onChange={e=>setEditDraft(d=>({...d,category:e.target.value}))}/></label><label className="seller-label">Description<textarea className="seller-input" maxLength="2000" rows="4" value={editDraft.description} onChange={e=>setEditDraft(d=>({...d,description:e.target.value}))}/></label><div className="seller-grid"><label className="seller-label">Selling price (KSh)<input className="seller-input" type="number" min="1" step="1" required value={editDraft.price_kes} onChange={e=>setEditDraft(d=>({...d,price_kes:e.target.value}))}/></label><label className="seller-label">Original price (optional)<input className="seller-input" type="number" min="1" step="1" value={editDraft.original_price_kes} onChange={e=>setEditDraft(d=>({...d,original_price_kes:e.target.value}))}/></label></div><div className="seller-grid"><label className="seller-label">Promotion starts<input className="seller-input" type="datetime-local" value={editDraft.promotion_starts_at} onChange={e=>setEditDraft(d=>({...d,promotion_starts_at:e.target.value}))}/></label><label className="seller-label">Promotion ends<input className="seller-input" type="datetime-local" value={editDraft.promotion_ends_at} onChange={e=>setEditDraft(d=>({...d,promotion_ends_at:e.target.value}))}/></label></div>{photoManager(editDraft,setEditDraft)}<label className="seller-label">General stock quantity (leave blank if using variants)<input className="seller-input" type="number" min="0" step="1" value={editDraft.stock_quantity} onChange={e=>setEditDraft(d=>({...d,stock_quantity:e.target.value}))}/></label><button className="seller-btn" disabled={busy}>{busy?'Saving…':'Save changes and submit for review'}</button></form><div style={{borderTop:'1px solid #e5e9ee',marginTop:22,paddingTop:16}}><h4>Footwear sizes, colours and stock</h4><p className="seller-muted">Each combination is tracked separately. Existing combinations with active orders cannot be removed.</p>{variantDraft.map((v,i)=><div className="seller-grid" key={v.id||i} style={{alignItems:'end'}}><label className="seller-label">Size<input className="seller-input" maxLength="20" value={v.size} onChange={e=>setVariantDraft(a=>a.map((x,n)=>n===i?{...x,size:e.target.value}:x))}/></label><label className="seller-label">Colour<input className="seller-input" maxLength="40" value={v.color} onChange={e=>setVariantDraft(a=>a.map((x,n)=>n===i?{...x,color:e.target.value}:x))}/></label><label className="seller-label">Hex swatch<input className="seller-input" type="color" value={v.color_hex||'#000000'} onChange={e=>setVariantDraft(a=>a.map((x,n)=>n===i?{...x,color_hex:e.target.value}:x))}/></label><label className="seller-label">Selling price (KSh)<input className="seller-input" type="number" min="1" step="1" value={v.price_kes} onChange={e=>setVariantDraft(a=>a.map((x,n)=>n===i?{...x,price_kes:e.target.value}:x))}/></label><label className="seller-label">Stock<input className="seller-input" type="number" min="0" step="1" value={v.stock_quantity} onChange={e=>setVariantDraft(a=>a.map((x,n)=>n===i?{...x,stock_quantity:e.target.value}:x))}/></label><button type="button" className="seller-btn light" onClick={()=>setVariantDraft(a=>a.filter((x,n)=>n!==i))}>Remove</button></div>)}<div className="seller-row"><button type="button" className="seller-btn light" onClick={()=>setVariantDraft(a=>[...a,{size:'',color:'',color_hex:'#000000',stock_quantity:'0',price_kes:String(editDraft?.price_kes||'')}])}>Add size/colour option</button><button type="button" className="seller-btn" disabled={busy} onClick={saveVariants}>Save variants and stock</button></div></div></div>}</section>}
 {tab==='advertising'&&<><section className="seller-panel"><h3>Choose how to list your products</h3><p className="seller-muted">Pay per product or choose a subscription with a fixed number of product slots for the selected period. With an active subscription, eligible products publish automatically after submission—no separate admin approval for each shoe. Subscription payments are verified by the administrator. No percentage is deducted from customer sales.</p>{data.subscription&&<div className="seller-success">Active {data.subscription.plan_code} subscription · expires {new Date(data.subscription.expires_at).toLocaleString('en-KE')}. You can list up to {data.subscription.product_limit} products during this period. {data.subscription.used_slots} slots are used and {data.subscription.remaining_slots} remain.</div>}<div className="seller-grid">{data.packages.map(p=><div className="seller-stat" key={p.code}><strong>{p.name}</strong>{p.offer_active&&<div className="seller-offer-tag">LIMITED-TIME {p.offer_percent}% OFF</div>}<h2>{money(p.effective_fee_kes??p.fee_kes)}</h2>{p.offer_active&&<div className="seller-muted"><s>{money(p.fee_kes)}</s> · Offer ends {new Date(p.offer_ends_at).toLocaleString('en-KE')}</div>}<div className="seller-muted">{p.billing_type==='subscription'?p.product_limit+' product slots · '+p.duration_days+' days':'One product listing'}</div><button className="seller-btn" style={{marginTop:14}} onClick={()=>{setPkg(p.code);setPayment(null)}}>Select package</button></div>)}</div><div className="seller-row" style={{marginTop:16}}><select className="seller-input" style={{maxWidth:220,margin:0}} value={pkg} onChange={e=>setPkg(e.target.value)}>{data.packages.map(p=><option value={p.code} key={p.code}>{p.name} — {money(p.effective_fee_kes??p.fee_kes)}</option>)}</select><button className="seller-btn" disabled={busy} onClick={createPayment}>Create M-Pesa payment request</button></div>{payment&&<form onSubmit={submitReference} className="seller-stat" style={{marginTop:16}}><h4>Pay {money(payment.amount_kes)} to M-Pesa</h4><p>Recipient: <strong>+254718896349</strong></p><p className="seller-muted">Complete the transfer using your M-Pesa app or menu, then enter the transaction code below. This is not an automatic STK push.</p><input className="seller-input" value={reference} onChange={e=>setReference(e.target.value)} placeholder="M-Pesa transaction code" required/><button className="seller-btn" style={{marginTop:10}} disabled={busy}>Submit payment reference</button></form>}</section><section className="seller-panel"><h3>Listing payment history</h3><table className="seller-table"><thead><tr><th>Package</th><th>Amount</th><th>Payment</th><th>Products used</th></tr></thead><tbody>{(data.payments||[]).map(p=><tr key={p.id}><td>{p.package_name}</td><td>{money(p.amount_kes)}</td><td>{p.payment_status}{p.payment_reference&&<div className="seller-muted">{p.payment_reference}</div>}</td><td>{p.billing_type==='subscription'?'Subscription · '+(p.duration_days||'')+' days':(p.product_ids||[]).length+'/'+p.product_limit}</td></tr>)}</tbody></table></section><section className="seller-panel"><h3>{data.subscription?'Add a product to your live shop':'Submit a product listing'}</h3>{(data.subscription||approvedPayments.length)?<form className="seller-form" onSubmit={submitProduct}>{data.subscription?<p className="seller-muted">Your active subscription covers this listing. No additional listing payment is required.</p>:<label className="seller-label">Verified Pay per product payment<select className="seller-input" value={product.payment_id||''} onChange={e=>setProduct(p=>({...p,payment_id:e.target.value}))} required><option value="">Choose an unused payment</option>{approvedPayments.map(p=><option key={p.id} value={p.id}>{p.package_name} · unused</option>)}</select></label>}<label className="seller-label">Product name<input className="seller-input" value={product.name} onChange={e=>setProduct(p=>({...p,name:e.target.value}))} required/></label><label className="seller-label">Category<input className="seller-input" value={product.category} onChange={e=>setProduct(p=>({...p,category:e.target.value}))} required/></label><label className="seller-label">Selling price (KSh)<input className="seller-input" type="number" min="1" value={product.price_kes} onChange={e=>setProduct(p=>({...p,price_kes:e.target.value}))} required/></label><label className="seller-label">Regular / original price (KSh) · optional<input className="seller-input" type="number" min="1" value={product.original_price_kes} onChange={e=>setProduct(p=>({...p,original_price_kes:e.target.value}))} placeholder="Leave blank for no discount"/></label>{product.original_price_kes&&<><div className="seller-stat"><strong>Promotion period</strong><div className="seller-muted">The discount is visible only between these dates and times. Use your local time.</div><label className="seller-label">Starts<input className="seller-input" type="datetime-local" value={product.promotion_starts_at} onChange={e=>setProduct(p=>({...p,promotion_starts_at:e.target.value}))} required/></label><label className="seller-label">Ends<input className="seller-input" type="datetime-local" min={product.promotion_starts_at||undefined} value={product.promotion_ends_at} onChange={e=>setProduct(p=>({...p,promotion_ends_at:e.target.value}))} required/></label>{discountPercent>0&&<strong>{discountPercent}% off · Save {money(Number(product.original_price_kes)-Number(product.price_kes))}</strong>}</div></>}{photoManager(product,setProduct)}<label className="seller-label">Description<textarea className="seller-input" rows="3" value={product.description} onChange={e=>setProduct(p=>({...p,description:e.target.value}))}/></label><label className="seller-label">Base stock quantity<input className="seller-input" type="number" min="0" value={product.stock_quantity} onChange={e=>setProduct(p=>({...p,stock_quantity:e.target.value}))} placeholder="Leave blank if using sizes and colours"/></label><VariantBuilder value={product.variants||[]} onChange={variants=>setProduct(p=>({...p,variants}))} defaultPrice={Number(product.price_kes)||0}/><button className="seller-btn" disabled={busy}>{data.subscription?'Publish product to marketplace':'Submit product for approval'}</button></form>:<div className="seller-alert">You need an active subscription or a verified Pay per product payment before submitting a listing.</div>}</section></>}
 {tab==='receipt-settings'&&<section className="seller-panel"><h3>Business receipt details</h3><p className="seller-muted">These details appear on your 80mm customer receipts. All fields are optional. Use a publicly accessible HTTPS image URL for your logo.</p><form onSubmit={saveReceiptSettings} className="seller-form"><label className="seller-label">Upload business logo<input className="seller-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(!file)return;if(!["image/png","image/jpeg","image/webp"].includes(file.type)){setError("Choose a PNG, JPG or WebP image.");e.target.value="";return}if(file.size>150*1024){setError("Logo must be 150 KB or smaller.");e.target.value="";return}const reader=new FileReader();reader.onload=()=>setReceiptSettings(s=>({...s,receipt_logo_url:String(reader.result||"")}));reader.onerror=()=>setError("Could not read that image. Try another file.");reader.readAsDataURL(file)}}/><small className="seller-muted">PNG, JPG or WebP · maximum 150 KB</small></label>{receiptSettings.receipt_logo_url&&<div style={{margin:"8px 0"}}><img src={receiptSettings.receipt_logo_url} alt="Business logo preview" style={{maxWidth:120,maxHeight:80,objectFit:"contain"}}/><button type="button" className="seller-btn secondary" onClick={()=>setReceiptSettings(s=>({...s,receipt_logo_url:""}))}>Remove logo</button></div>}<label className="seller-label">Business address<input className="seller-input" maxLength="300" placeholder="Street, town, county" value={receiptSettings.business_address} onChange={e=>setReceiptSettings(s=>({...s,business_address:e.target.value}))}/></label><label className="seller-label">Tax PIN (optional)<input className="seller-input" maxLength="40" placeholder="Enter your business tax PIN" value={receiptSettings.tax_pin} onChange={e=>setReceiptSettings(s=>({...s,tax_pin:e.target.value}))}/></label><p className="seller-muted">The tax PIN is displayed exactly as provided. Shoeshop does not verify it or certify tax compliance.</p><label className="seller-label">Receipt footer<textarea className="seller-input" rows="2" maxLength="240" placeholder="Thank you for shopping with us!" value={receiptSettings.receipt_footer} onChange={e=>setReceiptSettings(s=>({...s,receipt_footer:e.target.value}))}/></label><label className="seller-label">Return / exchange policy<textarea className="seller-input" rows="3" maxLength="500" placeholder="Explain your business return or exchange policy" value={receiptSettings.return_policy} onChange={e=>setReceiptSettings(s=>({...s,return_policy:e.target.value}))}/></label><button className="seller-btn" disabled={busy}>{busy?'Saving…':'Save receipt settings'}</button></form></section>}
 {tab==='reports'&&<><section className="seller-panel"><h3>Sales statements</h3><p className="seller-muted">Generate a date-filtered statement of payments you have confirmed, plus product performance.</p><div className="seller-row"><label className="seller-label">From<input className="seller-input" type="date" value={reportStart} max={reportEnd||today} onChange={e=>setReportStart(e.target.value)}/></label><label className="seller-label">To<input className="seller-input" type="date" value={reportEnd} min={reportStart} max={today} onChange={e=>setReportEnd(e.target.value)}/></label><button className="seller-btn" disabled={reportBusy||!reportStart||!reportEnd||reportStart>reportEnd} onClick={loadReport}>{reportBusy?'Generating…':'Generate statement'}</button></div></section>{report&&<><section className="seller-panel"><div className="seller-row" style={{justifyContent:'space-between'}}><div><h3>Statement summary</h3><p className="seller-muted">{report.start} to {report.end}</p></div><button className="seller-btn" onClick={downloadReport}>Download CSV</button></div><div className="seller-grid"><div className="seller-stat"><div className="seller-muted">Gross sales</div><h2>{money(report.totals?.gross_sales_kes)}</h2></div></div><p className="seller-muted">{report.totals?.paid_orders||0} paid orders in this period.</p></section><section className="seller-panel"><h3>Monthly breakdown</h3><table className="seller-table"><thead><tr><th>Month</th><th>Gross</th><th>Orders</th></tr></thead><tbody>{(report.monthly||[]).map((m,i)=><tr key={i}><td>{m.month}</td><td>{money(m.gross_sales_kes)}</td><td>{m.paid_orders}</td></tr>)}</tbody></table>{!report.monthly?.length&&<p className="seller-muted">No paid sales in this period.</p>}</section><section className="seller-panel"><h3>Product performance</h3><table className="seller-table"><thead><tr><th>Product</th><th>Units sold</th><th>Gross sales</th></tr></thead><tbody>{(report.products||[]).map((p,i)=><tr key={i}><td>{p.name}</td><td>{p.units_sold}</td><td>{money(p.gross_sales_kes)}</td></tr>)}</tbody></table>{!report.products?.length&&<p className="seller-muted">No product sales in this period.</p>}</section></>}</>}
 </div></>}
 </>}
  {approvalPopup&&<div className="receipt-overlay" role="dialog" aria-modal="true" aria-label="Seller approval notification"><section className="seller-panel" style={{width:'min(440px,calc(100vw - 32px))',margin:'auto',textAlign:'left'}}><div className="seller-notice-icon" style={{marginBottom:12}}><Check size={22}/></div><p className="seller-muted" style={{textTransform:'uppercase',letterSpacing:'.08em'}}>Account update</p><h2 style={{margin:'0 0 10px'}}>Your shop is approved</h2><p>{approvalPopup.message}</p><button className="seller-btn" style={{marginTop:14}} onClick={dismissApprovalPopup}>Continue to my workspace</button></section></div>}
 {selectedReceipt&&<div className="receipt-overlay" role="dialog" aria-modal="true" aria-label="Customer receipt">
 <div className="receipt-actions"><button className="seller-btn light" onClick={()=>setSelectedReceipt(null)}>Close</button><button className="seller-btn light" onClick={()=>shareReceipt(selectedReceipt)}>Share</button><button className="seller-btn light" onClick={()=>shareReceiptWhatsApp(selectedReceipt)}>WhatsApp</button><button className="seller-btn" onClick={()=>window.print()}>Print / Save PDF</button></div>
 <article className="receipt-paper"><div className="receipt-center">{data.seller.receipt_logo_url&&<div><img src={data.seller.receipt_logo_url} alt="Business logo" style={{maxWidth:"42mm",maxHeight:"22mm",objectFit:"contain",margin:"0 auto 5px"}}/></div>}<strong className="receipt-shop">{data.seller.display_name}</strong><div>{data.seller.phone}</div>{data.seller.email&&<div>{data.seller.email}</div>}{data.seller.business_address&&<div>{data.seller.business_address}</div>}{data.seller.tax_pin&&<div>Tax PIN: {data.seller.tax_pin}</div>}<div className="receipt-rule">================================</div><strong>CUSTOMER RECEIPT</strong><div>{receiptReference(selectedReceipt)}</div><div>{new Date(selectedReceipt.order_created_at).toLocaleString('en-KE')}</div></div>
 <div className="receipt-rule">--------------------------------</div><div>Customer: {selectedReceipt.customer_name||'Walk-in customer'}</div>{selectedReceipt.phone&&<div>Phone: {selectedReceipt.phone}</div>}<div className="receipt-rule">--------------------------------</div>
 <div className="receipt-items">{(selectedReceipt.items||[]).map((item,i)=><div className="receipt-item" key={i}><div>{item.name}{item.size?' / '+item.size:''}{item.color?' / '+item.color:''}</div><div className="receipt-item-line"><span>{item.quantity} x {money(item.unitPrice)}</span><strong>{money(item.lineTotal)}</strong></div></div>)}</div>
 <div className="receipt-rule">--------------------------------</div><div className="receipt-total"><span>TOTAL</span><strong>{money(selectedReceipt.gross_sales_kes)}</strong></div><div className="receipt-center receipt-payment"><strong>PAYMENT: {String(selectedReceipt.payment_status||'pending').toUpperCase()}</strong><div>{data.seller.receipt_footer||"Thank you for shopping with us!"}</div><div>Served by {data.seller.display_name}</div>{data.seller.return_policy&&<div style={{marginTop:8,textAlign:"left"}}><strong>RETURN POLICY</strong><div>{data.seller.return_policy}</div></div>}<div className="receipt-rule">================================</div><small>Powered by Shoeshop Marketplace</small></div></article></div>}

 </div></main>
}
createRoot(document.getElementById('root')).render(<SellerPage/>);
