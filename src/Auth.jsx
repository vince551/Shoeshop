import React,{useEffect,useState} from 'react';
import{createRoot}from'react-dom/client';
import{ArrowLeft,ArrowRight,LogOut,ShieldCheck,UserRound,Store}from'lucide-react';
import{authClient}from'./authClient.js';
import'./styles.css';

function AuthPage(){
 const[mode,setMode]=useState(window.location.pathname==='/register'?'register':window.location.pathname==='/account'?'account':'login');
 const[role,setRole]=useState(new URLSearchParams(window.location.search).get('owner')==='1'?'owner':'customer');
 const[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState('');
 const[session,setSession]=useState(null),[sessionChecked,setSessionChecked]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const[orders,setOrders]=useState([]),[ordersLoading,setOrdersLoading]=useState(false),[ordersError,setOrdersError]=useState('');
 const api=async(url,body)=>{const r=await fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Unable to complete sign in.');return d};
 useEffect(()=>{let live=true;authClient.getSession().then(({data,error})=>{if(live&&!error){setSession(data?.user?data:null);if(data?.user&&window.location.pathname==='/account')setMode('account')}if(live)setSessionChecked(true)}).catch(()=>{if(live)setSessionChecked(true)});return()=>{live=false}},[]);
 useEffect(()=>{
  if(mode!=='account'||!session?.user)return;
  let live=true;
  (async()=>{
   setOrdersLoading(true);setOrdersError('');
   try{
    const{data,error}=await authClient.token();
    if(error||!data?.token)throw new Error(error?.message||'Could not verify your customer session. Sign in again.');
    const response=await fetch('/api/account/orders',{headers:{Authorization:'Bearer '+data.token}});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Unable to load orders.');
    if(live)setOrders(Array.isArray(result.orders)?result.orders:[]);
   }catch(error){if(live)setOrdersError(error.message||'Order history is unavailable.');}
   finally{if(live)setOrdersLoading(false);}
  })();
  return()=>{live=false};
 },[mode,session?.user?.id]);
 const customerSubmit=async e=>{e.preventDefault();setBusy(true);setMessage('');try{if(mode==='register'){const{data,error}=await authClient.signUp.email({email:email.trim().toLowerCase(),password,name:name.trim()});if(error)throw new Error(error.message||'Registration failed.');setSession(data?.user?{user:data.user}:null);setMessage('Your customer account has been created.');window.location.href='/account';}else{const{data,error}=await authClient.signIn.email({email:email.trim().toLowerCase(),password});if(error)throw new Error(error.message||'Sign in failed.');setSession(data?.user?{user:data.user}:null);window.location.href='/account';}}catch(error){setMessage(error.message||'Authentication failed.')}finally{setBusy(false)}};
 const ownerSubmit=async e=>{e.preventDefault();setBusy(true);setMessage('');try{await api('/api/admin/login',{password});window.location.href='/admin'}catch(error){setMessage(error.message)}finally{setBusy(false)}};
 const signOut=async()=>{setBusy(true);try{await authClient.signOut();setSession(null);window.location.href='/'}catch(error){setMessage(error.message||'Could not sign out.')}finally{setBusy(false)}};
 if(mode==='account'){
  if(!sessionChecked)return <main className="auth-page"><section className="auth-card"><h1>Loading account…</h1><p>Checking your secure sign-in session.</p></section></main>;if(!session?.user){window.location.replace('/login');return null;}
  return <main className="auth-page"><a href="/" className="admin-back"><ArrowLeft size={16}/> Back to shop</a><section className="auth-card"><span className="admin-mark">SHOESHOP / CUSTOMER ACCOUNT</span><div className="auth-icon"><UserRound/></div><h1>Welcome{session.user.name?' back, '+session.user.name.split(' ')[0]:''}.</h1><p>You are signed in as <b>{session.user.email}</b>.</p><div className="auth-account-actions"><a className="admin-primary" href="/">Continue shopping <ArrowRight size={15}/></a><button className="admin-secondary" onClick={signOut} disabled={busy}><LogOut size={15}/> Sign out</button></div><div className="account-orders"><div className="account-orders-head"><h2>Your orders</h2><span>{orders.length} {orders.length===1?'order':'orders'}</span></div>{ordersLoading?<p>Loading your order history…</p>:ordersError?<p className="admin-alert" role="alert">{ordersError}</p>:orders.length===0?<p>You haven't placed an order while signed in yet. Your future purchases will appear here.</p>:orders.map(order=><article className="account-order" key={order.order_number}><div className="account-order-top"><b>{order.order_number}</b><span className={'tracking-status '+order.status}>{String(order.status).replaceAll('_',' ')}</span></div><div className="account-order-items">{(order.items||[]).map((item,i)=><p key={i}>{item.quantity} × {item.name}</p>)}</div><div className="account-order-foot"><b>KSh {Number(order.subtotal_kes).toLocaleString('en-KE')}</b><span>{new Date(order.created_at).toLocaleDateString('en-KE',{dateStyle:'medium'})}</span></div></article>)}</div><small>Only orders placed while you are signed in are linked to this account. Guest orders can still be tracked using their order reference and checkout phone number.</small></section></main>;
 }
 return <main className="auth-page"><a href="/" className="admin-back"><ArrowLeft size={16}/> Back to shop</a><section className="auth-card"><span className="admin-mark">SHOESHOP / SECURE ACCESS</span><h1>{role==='owner'?'Workshop access':mode==='register'?'Create your account':'Welcome back.'}</h1><p>{role==='owner'?'Sign in as the shop owner to manage products, orders and workshop requests.':'Sign in or create a customer account to use Shoeshop.'}</p><div className="auth-role-tabs"><button className={role==='customer'?'active':''} onClick={()=>{setRole('customer');setMessage('')}}><UserRound size={15}/> Customer</button><button className={role==='owner'?'active':''} onClick={()=>{setRole('owner');setMessage('')}}><Store size={15}/> Shop owner</button></div>
 {role==='customer'?<><div className="auth-mode-tabs"><button className={mode==='login'?'active':''} onClick={()=>{setMode('login');setMessage('')}}>Sign in</button><button className={mode==='register'?'active':''} onClick={()=>{setMode('register');setMessage('')}}>Create account</button></div><form className="auth-form" onSubmit={customerSubmit}>{mode==='register'&&<label>Full name<input required minLength="2" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>}<label>Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input required type="password" minLength="8" autoComplete={mode==='register'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></label><button className="admin-primary" disabled={busy}>{busy?'Please wait…':mode==='register'?'Create customer account':'Sign in'} <ArrowRight size={15}/></button></form></>:<form className="auth-form" onSubmit={ownerSubmit}><label>Owner password<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter owner password"/></label><button className="admin-primary" disabled={busy}>{busy?'Signing in…':'Open administration' } <ShieldCheck size={15}/></button><small>Owner access is verified securely by the server. Customer accounts cannot access administration.</small></form>}
 {message&&<p className="admin-alert" role="alert">{message}</p>}<p className="auth-footnote">Protected sign-in · Shoeshop</p></section></main>;
}
createRoot(document.getElementById('root')).render(<AuthPage/>);
