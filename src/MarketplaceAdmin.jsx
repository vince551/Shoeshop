import React,{useEffect,useState}from'react';
import{createRoot}from'react-dom/client';
import{Store,Check, X, ShieldCheck,Wallet,PackageCheck,Users,ArrowLeft,Menu,LogOut}from'lucide-react';
import'./styles.css';
const money=n=>'KSh '+Number(n||0).toLocaleString('en-KE');
function MarketplaceAdmin(){
 const[approvalPopup,setApprovalPopup]=useState(null);\n const[data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[tab,setTab]=useState('overview'),[refs,setRefs]=useState({}),[planPrices,setPlanPrices]=useState({}),[sidebarOpen,setSidebarOpen]=useState(()=>window.innerWidth>760);
 const load=async()=>{setError('');try{const r=await fetch('/api/admin?resource=marketplace',{credentials:'same-origin',cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Administrator access required.');setData(d)}catch(e){setError(e.message)}};
 useEffect(()=>{load()},[]);
 useEffect(()=>{if(tab!=='sellers')return;const pending=(data?.adminNotifications||[]).find(n=>n.notification_type==='seller_pending'&&!n.read_at);if(!pending)return;let shown=false;try{shown=localStorage.getItem('shoeshop-admin-approval-popup-'+pending.id)==='shown'}catch{}if(!shown)setApprovalPopup(pending)},[data,tab]);
 const dismissApprovalPopup=()=>{if(approvalPopup){try{localStorage.setItem('shoeshop-admin-approval-popup-'+approvalPopup.id,'shown')}catch{}setApprovalPopup(null)}};
 const adminNotificationAction=async(actionName,notification)=>{await action({action:actionName,notification_id:notification.id})};
 const markAllAdminNotificationsRead=async()=>{await action({action:'admin-notifications-read-all'})};
 const action=async(body)=>{setBusy(true);setError('');setNotice('');try{const r=await fetch('/api/admin?resource=marketplace',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(d.error||'Action failed.');setNotice('Marketplace record updated.');await load()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const tabs=[['overview','Overview'],['sellers','Shop approvals'],['notifications','Notifications'],['plans','Listing plans'],['payments','Listing payments'],['products','Product review'],['fulfilment','Seller fulfilment']];
 const logout=async()=>{setBusy(true);try{const r=await fetch('/api/admin/logout',{method:'POST',credentials:'same-origin'});if(!r.ok)throw new Error('Could not sign out. Please try again.');window.location.href='/login?owner=1'}catch(e){setError(e.message)}finally{setBusy(false)}};
 return <main className="market-admin"><style>{`
 .market-admin{min-height:100vh;background:#f4f6f8;color:#172434;padding:26px 16px;font-family:Inter,system-ui,sans-serif}.market-admin-wrap{max-width:1120px;margin:auto}.market-admin-header{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:22px}.market-admin-section{background:#fff;border:1px solid #e3e8ed;border-radius:16px;padding:18px;margin-bottom:16px}.market-admin-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.market-admin-stat{padding:16px;border:1px solid #e6ebef;border-radius:12px}.market-admin-nav{display:flex;gap:8px;overflow-x:auto;overflow-y:hidden;margin:18px 0;padding:8px;background:#e9eef3;border:1px solid #dce4eb;border-radius:12px;scrollbar-width:thin}.market-admin-nav button{flex:0 0 auto}.market-admin-nav button:first-child{font-weight:800}.market-admin-nav button,.market-admin-btn{padding:9px 13px;border:1px solid #dce3e9;border-radius:9px;background:#fff;color:#24384c;cursor:pointer;font-weight:650;white-space:nowrap}.market-admin-nav button.active,.market-admin-btn.primary{background:#142c45;color:#fff;border-color:#142c45}.market-admin-btn:disabled{opacity:.5}.market-admin-table{width:100%;border-collapse:collapse;font-size:13px}.market-admin-table th,.market-admin-table td{padding:11px 8px;border-bottom:1px solid #edf0f3;text-align:left;vertical-align:top}.market-admin-muted{color:#687786;font-size:12px}.market-admin-actions{display:flex;gap:6px;flex-wrap:wrap}.market-admin-alert{background:#fff2df;color:#7d4b08;padding:12px;border-radius:10px;margin-bottom:12px}.market-admin-success{background:#eaf7ef;color:#17643a;padding:12px;border-radius:10px;margin-bottom:12px}.market-admin-input{padding:8px;border:1px solid #d8e0e7;border-radius:8px;max-width:170px}@media(max-width:700px){.market-admin-stats{grid-template-columns:1fr}.market-admin-section{overflow-x:auto}.market-admin-table{min-width:700px}.market-admin-header{align-items:flex-start}}
/* Marketplace owner console consistency and responsive tables */
.market-admin{min-height:100vh;background:#f5f3ed;color:#292a24;padding:24px 20px 50px}
.market-admin-wrap{max-width:1440px;margin:0 auto}
.market-admin-header{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:19px 22px;border:1px solid #45453d;border-radius:5px;background:#292a24;color:#f5f3ed;box-shadow:0 8px 24px #292a2412}
.market-admin-header h1{font-family:'Playfair Display',Georgia,serif;font-weight:500}
.market-admin-header .market-admin-muted{color:#c8c0b3;font-size:11px;line-height:1.6}
.market-admin-muted{color:#777166;line-height:1.6}
.market-admin-actions{display:flex;flex-wrap:wrap;align-items:center;gap:7px}
.market-admin-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:38px;padding:8px 12px;border:1px solid #ded7cb;border-radius:4px;background:#faf8f3;color:#514b42;font-size:10px;font-weight:750;white-space:nowrap}
.market-admin-btn.primary{border-color:#a65c3d;background:#a65c3d;color:#fff}
.market-admin-btn:hover:not(:disabled){border-color:#a65c3d;color:#8f4c32}
.market-admin-btn.primary:hover:not(:disabled){background:#8f4c32;color:#fff}
.market-admin-btn:focus-visible,.market-admin-nav button:focus-visible{outline:2px solid #bd805f;outline-offset:3px}
.market-admin-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:18px 0}
.market-admin-stat{min-width:0;padding:18px;border:1px solid #e4dfd5;border-radius:5px;background:#fff;box-shadow:0 8px 24px #292a2408}
.market-admin-stat h2{margin:8px 0 0;color:#292a24;font-family:'Playfair Display',Georgia,serif;font-size:clamp(21px,2.4vw,29px);font-weight:500;overflow-wrap:anywhere}
.market-admin-nav{display:flex;flex-wrap:nowrap;gap:5px;max-width:100%;margin:16px 0;padding:6px;overflow-x:auto;border:1px solid #ded8cc;border-radius:5px;background:#eeeae1;scrollbar-width:thin;scrollbar-color:#bd805f #eeeae1}
.market-admin-nav button{flex:0 0 auto;min-height:40px;padding:9px 13px;border:1px solid transparent;border-radius:4px;background:transparent;color:#514b42;font-size:10px;font-weight:750;white-space:nowrap}
.market-admin-nav button:hover{border-color:#d5c5b6;background:#fff}
.market-admin-nav button.active{border-color:#292a24;background:#292a24;color:#fff}
.market-admin-section{min-width:0;margin:0 0 16px;padding:22px;border:1px solid #e4dfd5;border-radius:5px;background:#fff;box-shadow:0 8px 24px #292a2408}
.market-admin-section h2{color:#292a24;font-family:'Playfair Display',Georgia,serif;font-weight:500}
.market-admin-table{width:100%;border-collapse:collapse}
.market-admin-table th{padding:12px 10px;background:#f8f6f1;color:#62594d;font-size:9px;letter-spacing:.07em;text-align:left;text-transform:uppercase;white-space:nowrap}
.market-admin-table td{padding:12px 10px;border-bottom:1px solid #e9e4da;color:#514b42;font-size:11px;vertical-align:middle}
.market-admin-table tbody tr:hover td{background:#fcfaf6}
.market-admin-input{width:100%;min-width:85px;min-height:38px;padding:8px 10px;border:1px solid #dcd5c9;border-radius:4px;background:#fff;color:#292a24;font:inherit}
.market-admin-input:focus{outline:3px solid #a65c3d18;border-color:#a65c3d}
.market-admin-alert,.market-admin-success{margin:14px 0;padding:12px 14px;border-radius:4px;font-size:11px;line-height:1.6}
.market-admin-alert{border:1px solid #ead5c5;border-left:4px solid #a65c3d;background:#fbf3ee;color:#68422f}
.market-admin-success{border:1px solid #d8e4d1;border-left:4px solid #648269;background:#f1f6ee;color:#365b3d}
@media(max-width:760px){
 .market-admin{padding:12px 9px 30px}
 .market-admin-header{align-items:flex-start;flex-direction:column;padding:15px}
 .market-admin-header h1{font-size:20px!important}
 .market-admin-header>div{max-width:100%}
 .market-admin-actions{width:100%}
 .market-admin-stats{grid-template-columns:1fr;gap:8px;margin:12px 0}
 .market-admin-stat{padding:14px}
 .market-admin-stat h2{font-size:22px}
 .market-admin-nav{margin:12px 0}
 .market-admin-section{padding:15px 11px;overflow:visible}
 .market-admin-table-wrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}
 .market-admin-table{min-width:760px}
 .market-admin-actions .market-admin-btn{min-height:40px}
}
@media(max-width:380px){.market-admin{padding-inline:7px}.market-admin-header{padding:13px}.market-admin-section{padding:13px 9px}}


@media(max-width:760px){.market-admin-section:has(.market-admin-table){max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.market-admin-section .market-admin-table{min-width:760px}}
`}</style><style>{`
/* Shoeshop marketplace administration brand alignment */
.market-admin{background:#f5f3ed;color:#292a24;font-family:'DM Sans',Inter,system-ui,sans-serif;padding:24px 18px 48px}
.market-admin-wrap{max-width:none;width:100%}
.market-admin-layout{display:grid;grid-template-columns:210px minmax(0,1fr);gap:18px;margin-top:18px;align-items:start}
.market-admin-content{min-width:0}
.market-admin-menu-toggle{display:none;align-items:center;justify-content:center;width:40px;height:40px;flex:0 0 40px;border:1px solid #dedbd2;border-radius:8px;background:#f5f3ed;color:#292a24;cursor:pointer}
.market-admin-nav{display:flex;flex-direction:column;gap:6px;position:sticky;top:18px;align-self:start;width:210px;min-width:0;min-height:calc(100vh - 112px);overflow-y:auto;overflow-x:hidden;background:#171c24;color:#c5ccd6;border:1px solid #29313d;border-radius:24px;padding:20px 11px;box-shadow:0 12px 32px #171c2420}
.market-admin-nav button{display:flex;align-items:center;gap:9px;width:100%;min-height:46px;padding:0 10px;text-align:left;white-space:normal;border:0;border-radius:10px;background:transparent;color:#c5ccd6;font:600 12px inherit;cursor:pointer;transition:background .18s,color .18s}
.market-admin-nav button:hover{background:#252e3b;color:#fff}
.market-admin-nav button.active{background:#e7b86a;border-color:#e7b86a;color:#171c24;box-shadow:0 5px 16px #0002}
.market-admin-nav-bottom{margin-top:auto;padding:18px 1px 4px;border-top:1px solid #303946;display:grid;gap:9px}
.market-admin-nav-bottom a,.market-admin-nav-bottom button{display:flex;align-items:center;gap:9px;justify-content:flex-start;width:100%;min-height:44px;text-decoration:none;color:#d7dee8;background:transparent;border:1px solid #454f5c;border-radius:9px;padding:0 10px;font-size:12px;font-weight:700;cursor:pointer}
.market-admin-nav-bottom a:hover,.market-admin-nav-bottom button:hover{background:#252e3b;color:#fff}
.market-admin-sidebar-backdrop{display:none}
.market-admin-header{padding:18px 20px;background:#292a24;color:#fff;border-radius:10px}
.market-admin-header h1{font-family:'Playfair Display',Georgia,serif;font-weight:500;letter-spacing:-.02em}
.market-admin-header .market-admin-muted{color:#d2cabe}
.market-admin-section{min-width:0;margin:0 0 28px;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none;overflow:visible}.market-admin-section h2{margin:0 0 10px;padding:0 0 10px;border-bottom:1px solid #dedbd2}.market-admin-section>p{max-width:1000px;margin:8px 0 16px}
.market-admin-stat{padding:12px 16px 12px 0;border:0;border-right:1px solid #dedbd2;border-radius:0;background:transparent;box-shadow:none}.market-admin-stat:last-child{border-right:0}
.market-admin-nav{background:#eeeae1;border:1px solid #ded8cc;border-radius:9px;padding:7px}
.market-admin-nav button,.market-admin-btn{border:1px solid #ded8cc;border-radius:7px;background:#fff;color:#292a24}
.market-admin-nav button.active,.market-admin-btn.primary{background:#a65c3d;border-color:#a65c3d;color:#fff}
.market-admin-nav button:hover,.market-admin-btn:hover:not(:disabled){border-color:#a65c3d}
.market-admin-btn.primary:hover:not(:disabled){background:#8f4c32}
.market-admin-input{border:1px solid #d9d3c8;border-radius:6px;padding:9px 10px;background:#fff;color:#292a24}
.market-admin-table th{background:#f8f6f1;color:#62594d;font-size:11px;letter-spacing:.06em;text-transform:uppercase}
.market-admin-table th,.market-admin-table td{border-bottom-color:#e9e4da}
.market-admin-alert{background:#f8eee4;color:#86502f;border:1px solid #ead5c5;border-radius:8px;padding:12px}
.market-admin-success{background:#edf2e9;color:#365b3d;border:1px solid #d8e4d1;border-radius:8px;padding:12px}
@media(max-width:760px){
 .market-admin{padding:12px 9px 30px}
 .market-admin-layout{grid-template-columns:1fr;gap:12px}
 .market-admin-menu-toggle{display:inline-flex}
 .market-admin-nav{position:fixed;z-index:80;top:12px;left:10px;bottom:12px;width:min(290px,84vw);min-height:0;max-height:calc(100dvh - 24px);overflow-y:auto;border-radius:24px;padding:20px 14px 24px;transform:translateX(calc(-100% - 18px));transition:transform .22s ease;box-shadow:12px 0 32px #0004}
 .market-admin-nav.open{transform:translateX(0)}
 .market-admin-nav.closed{transform:translateX(calc(-100% - 18px))}
 .market-admin-sidebar-backdrop{display:block;position:fixed;inset:0;z-index:79;border:0;background:#171c2480}
 .market-admin-header{align-items:center;flex-direction:row;padding:16px}
 .market-admin-header h1{font-size:20px!important}
 .market-admin-section{padding:0;overflow:visible}.market-admin-section .market-admin-table-wrap{max-width:100%;overflow-x:auto}
 .market-admin-stats{grid-template-columns:1fr}
 .market-admin-actions{flex-wrap:wrap}
}
/* Marketplace management visual refresh */
.market-admin{background:#f2f0e9;padding:26px clamp(12px,2.4vw,34px) 56px}
.market-admin-header{max-width:1600px;margin:0 auto 22px;padding:22px 26px;border:1px solid #414239;border-radius:22px;background:linear-gradient(115deg,#292a24,#36372f);box-shadow:0 14px 36px #292a2418}
.market-admin-header h1{font-size:clamp(21px,2.3vw,29px)!important;letter-spacing:-.5px}
.market-admin-header svg{color:#bd805f}
.market-admin-layout{max-width:1600px;margin:0 auto;grid-template-columns:210px minmax(0,1fr);gap:22px}
.market-admin-nav{border-radius:26px;padding:14px 10px;background:#171c24;border-color:#29313d;box-shadow:0 14px 36px #171c2418}
.market-admin-nav button{min-height:45px;padding:0 12px;border-radius:12px;font-size:11px}
.market-admin-nav button.active{background:#e7b86a;border-color:#e7b86a;color:#171c24}
.market-admin-content{min-width:0}
.market-admin-stats{gap:12px;margin:0 0 18px}
.market-admin-stat{min-width:0;padding:18px 19px;border:1px solid #e5dfd4;border-radius:17px;background:#fffefa;box-shadow:0 8px 22px #292a2408}
.market-admin-stat h2{margin:9px 0 0;font-size:clamp(22px,2.5vw,31px);font-variant-numeric:tabular-nums}
.market-admin-section{margin:0 0 18px;padding:24px;border:1px solid #e5dfd4;border-radius:20px;background:#fffefa;box-shadow:0 10px 28px #292a2408}
.market-admin-section h2{margin:0 0 12px;padding:0 0 13px;border-bottom:1px solid #ebe6dc;font-size:clamp(19px,2vw,24px)}
.market-admin-section>p{font-size:12px;line-height:1.8}
.market-admin-btn{min-height:39px;border-radius:10px;font-size:11px;transition:transform .16s,border-color .16s,background .16s}
.market-admin-btn:hover:not(:disabled){transform:translateY(-1px)}
.market-admin-btn.primary{background:#a65c3d;border-color:#a65c3d;color:#fff}
.market-admin-btn.primary:hover:not(:disabled){background:#8f4c32;color:#fff}
.market-admin-table{border-collapse:separate;border-spacing:0;font-size:12px}
.market-admin-table th{padding:13px 12px;background:#f1eee6;font-size:9px;letter-spacing:.09em}
.market-admin-table th:first-child{border-radius:9px 0 0 9px}
.market-admin-table th:last-child{border-radius:0 9px 9px 0}
.market-admin-table td{padding:13px 12px;line-height:1.6}
.market-admin-table tbody tr:last-child td{border-bottom:0}
.market-admin-input{min-height:40px;border-radius:9px}
.market-admin-nav-bottom{padding-top:16px}
.market-admin-nav-bottom a,.market-admin-nav-bottom button{min-height:43px;border-radius:10px}
.market-admin-alert,.market-admin-success{border-radius:12px}
@media(max-width:760px){
 .market-admin{padding:12px 10px 30px}
 .market-admin-header{margin-bottom:14px;padding:15px 16px;border-radius:18px}
 .market-admin-layout{gap:12px}
 .market-admin-nav{border-radius:25px}
 .market-admin-section{padding:18px 14px;border-radius:16px}
 .market-admin-stat{padding:15px;border-radius:14px}
 .market-admin-table{min-width:760px}
}

/* Full-height fixed mobile navigation drawer */
@media(max-width:760px){
 .market-admin-nav{
  position:fixed!important;top:0!important;bottom:0!important;left:0!important;
  height:100vh;height:100dvh;max-height:none!important;min-height:0!important;
  width:min(290px,84vw)!important;margin:0!important;
  padding:24px 14px 28px!important;box-sizing:border-box;
  border-radius:0 24px 24px 0!important;
  transform:translateX(calc(-100% - 20px));
  overflow-y:auto!important;overscroll-behavior:contain;
 }
 .market-admin-nav.open{transform:translateX(0)}
 .market-admin-nav.closed{transform:translateX(calc(-100% - 20px))}
 .market-admin-sidebar-backdrop{position:fixed!important;inset:0!important}
}

/* Website-style marketplace administration layout */
.market-admin{padding:0 0 64px!important;background:#f7f5ef!important}
.market-admin-wrap{max-width:100%!important}
.market-admin-header{max-width:none!important;margin:0!important;padding:20px clamp(18px,4vw,64px)!important;border:0!important;border-bottom:1px solid #45453d!important;border-radius:0!important;box-shadow:none!important;background:#292a24!important;min-height:92px}
.market-admin-layout{max-width:1480px!important;padding:0 clamp(14px,3vw,38px)!important;margin:28px auto 0!important;gap:30px!important;grid-template-columns:220px minmax(0,1fr)!important}
.market-admin-nav{top:18px!important;min-height:calc(100vh - 36px)!important;border-radius:18px!important}
.market-admin-content{min-width:0}
.market-admin-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0!important;margin:0 0 30px!important;padding:20px 24px!important;border:1px solid #e4dfd5;border-radius:16px;background:#fffefa}
.market-admin-stat{padding:8px 18px!important;border:0!important;border-right:1px solid #e8e2d8!important;border-radius:0!important;box-shadow:none!important;background:transparent!important}
.market-admin-stat:last-child{border-right:0!important}
.market-admin-stat h2{font-size:clamp(23px,2.4vw,32px)!important}
.market-admin-section{padding:28px!important;margin-bottom:24px!important;border:1px solid #e5dfd4!important;border-radius:17px!important;background:#fffefa!important;box-shadow:0 10px 28px #292a2408!important}
.market-admin-section h2{font-size:clamp(20px,2vw,26px)!important;border:0!important;padding-bottom:5px!important}
.market-admin-section>p{max-width:820px!important;font-size:13px!important}
.market-admin-section .market-admin-stats{padding:0!important;border:0!important;background:transparent!important}
.market-admin-section .market-admin-stat{padding:18px!important;border:1px solid #e9e3d8!important;border-radius:13px!important;background:#fbfaf6!important}
.market-admin-section>div[style*="grid"]>button{border-radius:13px!important;padding:19px!important;min-height:118px!important;background:#fbfaf6!important;border-color:#e7e0d5!important}
.market-admin-section>div[style*="grid"]>button:hover{background:#f3eee4!important;border-color:#bd805f!important}
@media(max-width:760px){
 .market-admin{padding:0 0 40px!important}
 .market-admin-header{min-height:76px;padding:13px 15px!important}
 .market-admin-layout{padding:0 12px!important;margin:16px auto 0!important;gap:14px!important}
 .market-admin-nav{min-height:100dvh!important;border-radius:0 22px 22px 0!important}
 .market-admin-stats{grid-template-columns:1fr!important;padding:12px 16px!important;margin-bottom:18px!important}
 .market-admin-stat{border-right:0!important;border-bottom:1px solid #e8e2d8!important;padding:12px 2px!important}
 .market-admin-stat:last-child{border-bottom:0!important}
 .market-admin-section{padding:19px 15px!important;border-radius:15px!important}
 .market-admin-section .market-admin-stats{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:9px!important}
 .market-admin-section .market-admin-stat{padding:13px!important;border:1px solid #e9e3d8!important;border-radius:11px!important}
}


/* Editorial data workspace styling for each administration destination */
.market-admin-content>.market-admin-section{position:relative;overflow:hidden}
.market-admin-content>.market-admin-section>h2{display:flex;align-items:center;gap:10px;color:#292a24}
.market-admin-content>.market-admin-section>h2:before{content:"";display:block;width:4px;height:25px;border-radius:8px;background:#bd805f}
.market-admin-content>.market-admin-section>.market-admin-muted{max-width:760px;margin:0 0 20px;font-size:13px;line-height:1.8}
.market-admin-content>.market-admin-section>.market-admin-success{display:inline-flex;align-items:center;gap:12px;margin:4px 0 18px;padding:10px 14px;border-radius:999px;font-weight:700}
.market-admin-content>.market-admin-section>table{margin-top:10px}
.market-admin-content>.market-admin-section .market-admin-table{border-collapse:separate;border-spacing:0 5px}
.market-admin-content>.market-admin-section .market-admin-table thead th{position:sticky;top:0;z-index:1;background:#f0ede5;padding:14px 13px;color:#655b4e}
.market-admin-content>.market-admin-section .market-admin-table tbody tr{background:#fff}
.market-admin-content>.market-admin-section .market-admin-table tbody td{padding:15px 13px;border-top:1px solid #eee9df;border-bottom:1px solid #eee9df;vertical-align:middle}
.market-admin-content>.market-admin-section .market-admin-table tbody td:first-child{border-left:1px solid #eee9df;border-radius:10px 0 0 10px}
.market-admin-content>.market-admin-section .market-admin-table tbody td:last-child{border-right:1px solid #eee9df;border-radius:0 10px 10px 0}
.market-admin-content>.market-admin-section .market-admin-table tbody tr:hover td{background:#fcf8f1}
.market-admin-content>.market-admin-section .market-admin-table strong{color:#292a24;font-size:12px}
.market-admin-content>.market-admin-section .market-admin-table .market-admin-muted{font-size:10px;line-height:1.7}
.market-admin-content>.market-admin-section .market-admin-table td:nth-child(4){font-weight:700}
.market-admin-content>.market-admin-section .market-admin-table td .market-admin-actions{gap:7px}
.market-admin-content>.market-admin-section .market-admin-table td .market-admin-btn{min-height:35px;padding:7px 11px}
.market-admin-content>.market-admin-section .market-admin-table input{max-width:130px}
@media(max-width:760px){
 .market-admin-content>.market-admin-section{overflow:visible}
 .market-admin-content>.market-admin-section>.market-admin-muted{font-size:12px}
 .market-admin-content>.market-admin-section>.market-admin-success{border-radius:12px;display:flex;flex-wrap:wrap}
 .market-admin-content>.market-admin-section>.market-admin-table{min-width:760px}
}

`}</style>
 <div className="market-admin-wrap"><header className="market-admin-header"><div style={{display:'flex',alignItems:'center',gap:12,minWidth:0}}><button type="button" className="market-admin-menu-toggle" aria-label={sidebarOpen?'Close navigation':'Open navigation'} aria-expanded={sidebarOpen} onClick={()=>setSidebarOpen(v=>!v)}>{sidebarOpen?<X size={18}/>:<Menu size={18}/>}</button><div><div style={{display:'flex',gap:10,alignItems:'center'}}><Store size={25}/><h1 style={{fontSize:23,margin:0}}>Marketplace administration</h1></div><div className="market-admin-muted">Seller approvals · listing subscriptions · direct seller payments</div></div></div></header>
 {error&&<div className="market-admin-alert">{error}</div>}{notice&&<div className="market-admin-success">{notice}</div>}
 {data&&<><div className="market-admin-layout">{sidebarOpen&&window.innerWidth<=760&&<button type="button" className="market-admin-sidebar-backdrop" aria-label="Close navigation" onClick={()=>setSidebarOpen(false)}/>}<nav className={'market-admin-nav '+(sidebarOpen?'open':'closed')} aria-label="Marketplace administration navigation">{tabs.map(([id,label])=><button type="button" className={tab===id?'active':''} key={id} aria-current={tab===id?'page':undefined} onClick={()=>{setTab(id);if(window.innerWidth<=760)setSidebarOpen(false)}}>{label}</button>)}<div className="market-admin-nav-bottom"><a href="/admin"><ArrowLeft size={14}/> Main admin</a><button type="button" onClick={logout} disabled={busy}><LogOut size={14}/> Sign out</button></div></nav><div className="market-admin-content"><section className="market-admin-stats"><div className="market-admin-stat"><div className="market-admin-muted">Marketplace sales recorded</div><h2>{money(data.totals?.marketplace_sales)}</h2></div><div className="market-admin-stat"><div className="market-admin-muted">Customer payments awaiting sellers</div><h2>{data.totals?.awaiting_payment||0}</h2></div><div className="market-admin-stat"><div className="market-admin-muted">Seller orders paid directly</div><h2>{data.totals?.paid_seller_orders||0}</h2></div></section>
 {tab==='overview'&&<section className="market-admin-section">
 <h2>Marketplace overview</h2>
 <p className="market-admin-muted">A single view of seller onboarding, listing activity, fulfilment and marketplace finance. Select a workspace below to review and manage its records.</p>
 <div className="market-admin-stats" style={{gridTemplateColumns:'repeat(auto-fit,minmax(155px,1fr))'}}>
  <div className="market-admin-stat"><div className="market-admin-muted">Pending shop applications</div><h2>{(data.sellers||[]).filter(s=>!['approved','rejected','suspended'].includes(String(s.status||'').toLowerCase())).length}</h2><button type="button" className="market-admin-btn" onClick={()=>setTab('sellers')}>Review shops</button></div>
  <div className="market-admin-stat"><div className="market-admin-muted">Approved shops</div><h2>{(data.sellers||[]).filter(s=>String(s.status||'').toLowerCase()==='approved').length}</h2><button type="button" className="market-admin-btn" onClick={()=>setTab('sellers')}>Manage sellers</button></div>
  <div className="market-admin-stat"><div className="market-admin-muted">Products awaiting review</div><h2>{(data.products||[]).filter(p=>!['approved','rejected'].includes(String(p.listing_status||'').toLowerCase())).length}</h2><button type="button" className="market-admin-btn" onClick={()=>setTab('products')}>Review products</button></div>
  <div className="market-admin-stat"><div className="market-admin-muted">Listing payments to verify</div><h2>{(data.payments||[]).filter(p=>!['paid','failed'].includes(String(p.payment_status||'').toLowerCase())).length}</h2><button type="button" className="market-admin-btn" onClick={()=>setTab('payments')}>Verify payments</button></div>
  <div className="market-admin-stat"><div className="market-admin-muted">Seller listing payments to verify</div><h2>{(data.payments||[]).filter(p=>!['paid','failed'].includes(String(p.payment_status||'').toLowerCase())).length}</h2><button type="button" className="market-admin-btn" onClick={()=>setTab('payments')}>Review listing payments</button></div>
  <div className="market-admin-stat"><div className="market-admin-muted">Seller fulfilment records</div><h2>{(data.sellerOrders||[]).filter(o=>!['completed','cancelled'].includes(String(o.order_status||'').toLowerCase())).length}</h2><button type="button" className="market-admin-btn" onClick={()=>setTab('fulfilment')}>View fulfilment</button></div>
 </div>
 <h2 style={{marginTop:26}}>Marketplace workspaces</h2>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12}}>
  {[['sellers','Shop approvals','Authorize sellers and manage shop access.'],['plans','Listing plans','Manage subscription and listing package pricing.'],['payments','Listing payments','Verify seller subscription and listing payments.'],['products','Product review','Approve or reject submitted marketplace products.'],['fulfilment','Seller fulfilment','Track direct seller payments and customer order progress.']].map(([id,label,desc])=><button type="button" key={id} className="market-admin-btn" style={{display:'block',textAlign:'left',whiteSpace:'normal',padding:15,minHeight:94}} onClick={()=>setTab(id)}><strong style={{display:'block',fontSize:12,marginBottom:7}}>{label}</strong><span className="market-admin-muted">{desc}</span></button>)}
 </div>
 </section>}{tab==='notifications'&&<section className="market-admin-section"><div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><div><h2>Marketplace notifications</h2><p className="market-admin-muted">Important seller applications, listing payments and product submissions. Closing a pop-up does not remove anything here.</p></div><button className="market-admin-btn" disabled={busy||!Number(data.adminNotificationCount)} onClick={markAllAdminNotificationsRead}>Mark all as read</button></div>{(data.adminNotifications||[]).map(n=><article key={n.id} style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'flex-start',padding:'14px 0',borderBottom:'1px solid #e9e4da'}}><div><strong>{n.title}</strong>{!n.read_at&&<span style={{marginLeft:8,fontSize:10,fontWeight:800,color:'#a65c3d'}}>NEW</span>}<p className="market-admin-muted" style={{margin:'5px 0'}}>{n.message}</p><small className="market-admin-muted">{new Date(n.created_at).toLocaleString('en-KE')}</small></div><div className="market-admin-actions"><button className="market-admin-btn" disabled={busy} onClick={()=>adminNotificationAction(n.read_at?'admin-notification-unread':'admin-notification-read',n)}>{n.read_at?'Mark unread':'Mark read'}</button><button className="market-admin-btn" disabled={busy} onClick={()=>adminNotificationAction('admin-notification-clear',n)}>Clear</button></div></article>)}{!data.adminNotifications?.length&&<p className="market-admin-muted">No notifications. New marketplace activity will appear here.</p>}</section>}{tab==='plans'&&<section className="market-admin-section"><h2>Seller listing plans</h2><p className="market-admin-muted">Set the price sellers pay to list products. Subscription plans provide unlimited active listings for their duration. Changes affect new payment requests; existing verified subscriptions keep their original expiry.</p><table className="market-admin-table"><thead><tr><th>Plan</th><th>Access</th><th>Price (KSh)</th><th>Status</th><th>Action</th></tr></thead><tbody>{(data.plans||[]).filter(p=>['per_product','weekly','monthly','yearly'].includes(p.code)).map(p=><tr key={p.code}><td><strong>{p.name}</strong></td><td>{p.billing_type==='subscription'?'Unlimited · '+p.duration_days+' days':'One product'}</td><td><input className="market-admin-input" type="number" min="0" value={planPrices[p.code]??p.fee_kes} onChange={e=>setPlanPrices(x=>({...x,[p.code]:e.target.value}))}/></td><td>{p.active?'Active':'Inactive'}</td><td><div className="market-admin-actions"><button className="market-admin-btn primary" disabled={busy} onClick={()=>action({action:'update-listing-plan',code:p.code,fee_kes:Number(planPrices[p.code]??p.fee_kes),active:true})}>Save price</button><button className="market-admin-btn" disabled={busy} onClick={()=>action({action:'update-listing-plan',code:p.code,fee_kes:Number(planPrices[p.code]??p.fee_kes),active:!p.active})}>{p.active?'Disable':'Enable'}</button></div></td></tr>)}</tbody></table></section>}{tab==='sellers'&&<section className="market-admin-section"><h2>Shop authorization &amp; seller approvals</h2><p className="market-admin-muted">This is where you authorize shops. Review each seller application and select Approve to authorize the shop. Only approved sellers can proceed to submit products for listing review.</p><div className="market-admin-success" style={{marginTop:12}}>Pending applications: {(data.sellers||[]).filter(s=>!['approved','rejected','suspended'].includes(String(s.status||'').toLowerCase())).length} · Approved shops: {(data.sellers||[]).filter(s=>String(s.status||'').toLowerCase()==='approved').length}</div><table className="market-admin-table"><thead><tr><th>Shop / seller</th><th>Contact</th><th>Products</th><th>Authorization status</th><th>Decision</th></tr></thead><tbody>{(data.sellers||[]).map(s=><tr key={s.id}><td><strong>{s.display_name}</strong><div className="market-admin-muted">{s.email}</div></td><td>{s.phone}<div className="market-admin-muted">M-Pesa: {(Object.keys(s.pending_payment_details||{}).length?s.pending_payment_details:s.payment_details)?.mpesa_number||s.mpesa_number||'—'}</div><div className="market-admin-muted">Pochi: {(Object.keys(s.pending_payment_details||{}).length?s.pending_payment_details:s.payment_details)?.pochi_number||'—'} · Till: {(Object.keys(s.pending_payment_details||{}).length?s.pending_payment_details:s.payment_details)?.till_number||'—'}</div><div className="market-admin-muted">Paybill: {(Object.keys(s.pending_payment_details||{}).length?s.pending_payment_details:s.payment_details)?.paybill_number||'—'} / {(Object.keys(s.pending_payment_details||{}).length?s.pending_payment_details:s.payment_details)?.paybill_account||'—'}</div><div className="market-admin-muted">Bank: {(Object.keys(s.pending_payment_details||{}).length?s.pending_payment_details:s.payment_details)?.bank_name||'—'} {(Object.keys(s.pending_payment_details||{}).length?s.pending_payment_details:s.payment_details)?.bank_account||''}</div><div className="market-admin-muted">Recipient: {(Object.keys(s.pending_payment_details||{}).length?s.pending_payment_details:s.payment_details)?.account_name||'Not provided'} · Details: {s.payment_details_status||'pending'}</div></td><td>{s.product_count}</td><td>{s.status}</td><td><div className="market-admin-actions"><button className="market-admin-btn primary" disabled={busy||String(s.status||'').toLowerCase()==='approved'} onClick={()=>action({action:'seller-status',seller_id:s.id,status:'approved'})}>{String(s.status||'').toLowerCase()==='approved'?'Approved':'Approve shop'}</button><button className="market-admin-btn" disabled={busy} onClick={()=>action({action:'seller-status',seller_id:s.id,status:'suspended'})}>Suspend</button><button className="market-admin-btn" disabled={busy} onClick={()=>action({action:'seller-status',seller_id:s.id,status:'rejected'})}>Reject</button>{s.pending_payment_details&&Object.keys(s.pending_payment_details).length>0&&<><button className="market-admin-btn primary" disabled={busy} onClick={()=>action({action:'seller-payment-details-decision',seller_id:s.id,status:'approved'})}>Approve payment details</button><button className="market-admin-btn" disabled={busy} onClick={()=>action({action:'seller-payment-details-decision',seller_id:s.id,status:'rejected'})}>Reject payment details</button></>}</div></td></tr>)}</tbody></table>{!data.sellers?.length&&<p className="market-admin-muted">No seller applications.</p>}</section>}
 {tab==='payments'&&<section className="market-admin-section"><h2>Advertising payments</h2><p className="market-admin-muted">Verify the M-Pesa transaction in the receiving account before marking a payment as paid.</p><table className="market-admin-table"><thead><tr><th>Seller</th><th>Package</th><th>Amount</th><th>Reference</th><th>Status</th><th>Action</th></tr></thead><tbody>{(data.payments||[]).map(p=><tr key={p.id}><td>{p.display_name}</td><td>{p.package_name}<div className="market-admin-muted">{p.billing_type==='subscription'?'Unlimited · '+p.duration_days+' days':'One product'}</div></td><td>{money(p.amount_kes)}</td><td>{p.payment_reference||'Awaiting reference'}</td><td>{p.payment_status}</td><td><div className="market-admin-actions"><button className="market-admin-btn primary" disabled={busy||!p.payment_reference||p.payment_status==='paid'} onClick={()=>action({action:'verify-listing-payment',payment_id:p.id,status:'paid',payment_reference:p.payment_reference})}>Verify paid</button><button className="market-admin-btn" disabled={busy||p.payment_status==='paid'} onClick={()=>action({action:'verify-listing-payment',payment_id:p.id,status:'failed',note:'Payment not verified'})}>Reject</button></div></td></tr>)}</tbody></table></section>}
 {tab==='products'&&<section className="market-admin-section"><h2>Product review queue</h2><table className="market-admin-table"><thead><tr><th>Product</th><th>Seller</th><th>Price / promotion period</th><th>Payment</th><th>Review status</th><th>Action</th></tr></thead><tbody>{(data.products||[]).map(p=><tr key={p.id}><td><strong>{p.name}</strong><div className="market-admin-muted">{p.category}</div></td><td>{p.seller_name}</td><td>{money(p.price_kes)}{p.original_price_kes&&<div className="market-admin-muted">{p.promotion_active?'Promotion active':'Promotion scheduled / ended'} · Promo {money(p.promotion_price_kes)} · Regular {money(p.original_price_kes)} · {new Date(p.promotion_starts_at).toLocaleString('en-KE')} – {new Date(p.promotion_ends_at).toLocaleString('en-KE')}</div>}</td><td>{p.listing_payment_status}</td><td>{p.listing_status}</td><td><div className="market-admin-actions"><button className="market-admin-btn primary" disabled={busy||p.listing_payment_status!=='paid'} onClick={()=>action({action:'product-decision',product_id:p.id,status:'approved'})}>Approve</button><button className="market-admin-btn" disabled={busy} onClick={()=>action({action:'product-decision',product_id:p.id,status:'rejected',note:'Listing did not meet marketplace requirements.'})}>Reject</button></div></td></tr>)}</tbody></table></section>}
 {tab==='fulfilment'&&<section className="market-admin-section"><h2>Seller fulfilment progress</h2><p className="market-admin-muted">Review seller delivery updates and whether each seller has confirmed the customer's direct payment. ShoeShop does not collect or pay out seller product-sale funds.</p><table className="market-admin-table"><thead><tr><th>Order</th><th>Seller</th><th>Customer</th><th>Seller progress</th><th>Direct payment</th><th>Payment reference</th></tr></thead><tbody>{(data.sellerOrders||[]).map(o=><tr key={o.id}><td>{o.order_number}</td><td>{o.seller_name}</td><td>{o.customer_name}<div className="market-admin-muted">{o.phone}</div></td><td>{o.seller_status}</td><td>{o.payment_status}</td><td>{o.payment_reference||'Awaiting seller confirmation'}</td></tr>)}</tbody></table>{!data.sellerOrders?.length&&<p className="market-admin-muted">No seller fulfilment records yet.</p>}</section>}
 {approvalPopup&&<div role="dialog" aria-modal="true" aria-label="Pending seller approvals" style={{position:'fixed',inset:0,zIndex:1000,background:'#171c2480',display:'grid',placeItems:'center',padding:18}}><section style={{width:'min(440px,100%)',padding:24,background:'#fffdf8',border:'1px solid #ded8cc',borderRadius:12,boxShadow:'0 24px 80px #0004'}}><div style={{fontSize:10,fontWeight:800,letterSpacing:'.12em',color:'#a65c3d',textTransform:'uppercase'}}>Marketplace alert</div><h2 style={{margin:'9px 0'}}>Seller approval pending</h2><p className="market-admin-muted">{approvalPopup.message}</p><p className="market-admin-muted">You can close this alert and review the application whenever you are ready. No decision is required here.</p><div className="market-admin-actions" style={{justifyContent:'flex-end',marginTop:18}}><button className="market-admin-btn" onClick={dismissApprovalPopup}>Close for now</button><button className="market-admin-btn primary" onClick={()=>{dismissApprovalPopup();setTab('sellers')}}>Review applications</button></div></section></div>} </div></div></>}
 </div></main>
}
createRoot(document.getElementById('root')).render(<MarketplaceAdmin/>);
