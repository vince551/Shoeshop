import React,{useEffect,useState}from'react';
import{createRoot}from'react-dom/client';
import{Store,RefreshCw,Check, X, ShieldCheck,Wallet,PackageCheck,Users,ArrowLeft}from'lucide-react';
import'./styles.css';
const money=n=>'KSh '+Number(n||0).toLocaleString('en-KE');
function MarketplaceAdmin(){
 const[data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[tab,setTab]=useState('sellers'),[refs,setRefs]=useState({}),[planPrices,setPlanPrices]=useState({});
 const load=async()=>{setError('');try{const r=await fetch('/api/admin?resource=marketplace',{credentials:'same-origin',cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Administrator access required.');setData(d)}catch(e){setError(e.message)}};
 useEffect(()=>{load()},[]);
 const action=async(body)=>{setBusy(true);setError('');setNotice('');try{const r=await fetch('/api/admin?resource=marketplace',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(d.error||'Action failed.');setNotice('Marketplace record updated.');await load()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const tabs=[['sellers','Shop approvals'],['plans','Listing plans'],['payments','Listing payments'],['products','Product review'],['fulfilment','Seller fulfilment'],['ledger','Commission ledger'],['payouts','Payout requests']];
 return <main className="market-admin"><style>{`
 .market-admin{min-height:100vh;background:#f4f6f8;color:#172434;padding:26px 16px;font-family:Inter,system-ui,sans-serif}.market-admin-wrap{max-width:1120px;margin:auto}.market-admin-header{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:22px}.market-admin-card{background:#fff;border:1px solid #e3e8ed;border-radius:16px;padding:18px;margin-bottom:16px}.market-admin-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.market-admin-stat{padding:16px;border:1px solid #e6ebef;border-radius:12px}.market-admin-nav{display:flex;gap:8px;overflow-x:auto;overflow-y:hidden;margin:18px 0;padding:8px;background:#e9eef3;border:1px solid #dce4eb;border-radius:12px;scrollbar-width:thin}.market-admin-nav button{flex:0 0 auto}.market-admin-nav button:first-child{font-weight:800}.market-admin-nav button,.market-admin-btn{padding:9px 13px;border:1px solid #dce3e9;border-radius:9px;background:#fff;color:#24384c;cursor:pointer;font-weight:650;white-space:nowrap}.market-admin-nav button.active,.market-admin-btn.primary{background:#142c45;color:#fff;border-color:#142c45}.market-admin-btn:disabled{opacity:.5}.market-admin-table{width:100%;border-collapse:collapse;font-size:13px}.market-admin-table th,.market-admin-table td{padding:11px 8px;border-bottom:1px solid #edf0f3;text-align:left;vertical-align:top}.market-admin-muted{color:#687786;font-size:12px}.market-admin-actions{display:flex;gap:6px;flex-wrap:wrap}.market-admin-alert{background:#fff2df;color:#7d4b08;padding:12px;border-radius:10px;margin-bottom:12px}.market-admin-success{background:#eaf7ef;color:#17643a;padding:12px;border-radius:10px;margin-bottom:12px}.market-admin-input{padding:8px;border:1px solid #d8e0e7;border-radius:8px;max-width:170px}@media(max-width:700px){.market-admin-stats{grid-template-columns:1fr}.market-admin-card{overflow-x:auto}.market-admin-table{min-width:700px}.market-admin-header{align-items:flex-start}}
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
.market-admin-card{min-width:0;margin:0 0 16px;padding:22px;border:1px solid #e4dfd5;border-radius:5px;background:#fff;box-shadow:0 8px 24px #292a2408}
.market-admin-card h2{color:#292a24;font-family:'Playfair Display',Georgia,serif;font-weight:500}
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
 .market-admin-card{padding:15px 11px;overflow:visible}
 .market-admin-table-wrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}
 .market-admin-table{min-width:760px}
 .market-admin-actions .market-admin-btn{min-height:40px}
}
@media(max-width:380px){.market-admin{padding-inline:7px}.market-admin-header{padding:13px}.market-admin-card{padding:13px 9px}}


@media(max-width:760px){.market-admin-card:has(.market-admin-table){max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.market-admin-card .market-admin-table{min-width:760px}}
`}</style><style>{`
/* Shoeshop marketplace administration brand alignment */
.market-admin{background:#f5f3ed;color:#292a24;font-family:'DM Sans',Inter,system-ui,sans-serif;padding:24px 18px 48px}
.market-admin-wrap{max-width:none;width:100%}
.market-admin-header{padding:18px 20px;background:#292a24;color:#fff;border-radius:10px}
.market-admin-header h1{font-family:'Playfair Display',Georgia,serif;font-weight:500;letter-spacing:-.02em}
.market-admin-header .market-admin-muted{color:#d2cabe}
.market-admin-card{border:1px solid #e3dfd5;border-radius:10px;box-shadow:0 10px 28px #292a2408;padding:22px}
.market-admin-stat{border:1px solid #e3dfd5;border-radius:9px;background:#fff}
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
@media(max-width:700px){
 .market-admin{padding:12px 9px 30px}
 .market-admin-header{align-items:flex-start;flex-direction:column;padding:16px}
 .market-admin-header h1{font-size:20px!important}
 .market-admin-card{padding:15px;overflow-x:auto}
 .market-admin-stats{grid-template-columns:1fr}
 .market-admin-nav{margin:12px 0;max-width:100%}
 .market-admin-actions{flex-wrap:wrap}
}
`}</style>
 <div className="market-admin-wrap"><header className="market-admin-header"><div><div style={{display:'flex',gap:10,alignItems:'center'}}><Store size={25}/><h1 style={{fontSize:23,margin:0}}>Marketplace administration</h1></div><div className="market-admin-muted">Seller approvals · listing payments · 10% commissions · payouts</div></div><div className="market-admin-actions"><a className="market-admin-btn" href="/admin">Main admin</a><button className="market-admin-btn" onClick={load}><RefreshCw size={14} style={{verticalAlign:'middle'}}/> Refresh</button></div></header>
 {error&&<div className="market-admin-alert">{error}</div>}{notice&&<div className="market-admin-success">{notice}</div>}
 {data&&<><section className="market-admin-stats"><div className="market-admin-stat"><div className="market-admin-muted">Marketplace sales recorded</div><h2>{money(data.totals?.marketplace_sales)}</h2></div><div className="market-admin-stat"><div className="market-admin-muted">10% commission ledger</div><h2>{money(data.totals?.commission_total)}</h2></div><div className="market-admin-stat"><div className="market-admin-muted">Commission entries</div><h2>{data.totals?.commission_entries||0}</h2></div></section>
 <nav className="market-admin-nav">{tabs.map(([id,label])=><button className={tab===id?'active':''} key={id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
 {tab==='plans'&&<section className="market-admin-card"><h2>Seller listing plans</h2><p className="market-admin-muted">Set the price sellers pay to list products. Subscription plans provide unlimited active listings for their duration. Changes affect new payment requests; existing verified subscriptions keep their original expiry.</p><table className="market-admin-table"><thead><tr><th>Plan</th><th>Access</th><th>Price (KSh)</th><th>Status</th><th>Action</th></tr></thead><tbody>{(data.plans||[]).filter(p=>['per_product','weekly','monthly','yearly'].includes(p.code)).map(p=><tr key={p.code}><td><strong>{p.name}</strong></td><td>{p.billing_type==='subscription'?'Unlimited · '+p.duration_days+' days':'One product'}</td><td><input className="market-admin-input" type="number" min="0" value={planPrices[p.code]??p.fee_kes} onChange={e=>setPlanPrices(x=>({...x,[p.code]:e.target.value}))}/></td><td>{p.active?'Active':'Inactive'}</td><td><div className="market-admin-actions"><button className="market-admin-btn primary" disabled={busy} onClick={()=>action({action:'update-listing-plan',code:p.code,fee_kes:Number(planPrices[p.code]??p.fee_kes),active:true})}>Save price</button><button className="market-admin-btn" disabled={busy} onClick={()=>action({action:'update-listing-plan',code:p.code,fee_kes:Number(planPrices[p.code]??p.fee_kes),active:!p.active})}>{p.active?'Disable':'Enable'}</button></div></td></tr>)}</tbody></table></section>}{tab==='sellers'&&<section className="market-admin-card"><h2>Shop authorization &amp; seller approvals</h2><p className="market-admin-muted">This is where you authorize shops. Review each seller application and select Approve to authorize the shop. Only approved sellers can proceed to submit products for listing review.</p><div className="market-admin-success" style={{marginTop:12}}>Pending applications: {(data.sellers||[]).filter(s=>!['approved','rejected','suspended'].includes(String(s.status||'').toLowerCase())).length} · Approved shops: {(data.sellers||[]).filter(s=>String(s.status||'').toLowerCase()==='approved').length}</div><table className="market-admin-table"><thead><tr><th>Shop / seller</th><th>Contact</th><th>Products</th><th>Authorization status</th><th>Decision</th></tr></thead><tbody>{(data.sellers||[]).map(s=><tr key={s.id}><td><strong>{s.display_name}</strong><div className="market-admin-muted">{s.email}</div></td><td>{s.phone}</td><td>{s.product_count}</td><td>{s.status}</td><td><div className="market-admin-actions"><button className="market-admin-btn primary" disabled={busy||String(s.status||'').toLowerCase()==='approved'} onClick={()=>action({action:'seller-status',seller_id:s.id,status:'approved'})}>{String(s.status||'').toLowerCase()==='approved'?'Approved':'Approve shop'}</button><button className="market-admin-btn" disabled={busy} onClick={()=>action({action:'seller-status',seller_id:s.id,status:'suspended'})}>Suspend</button><button className="market-admin-btn" disabled={busy} onClick={()=>action({action:'seller-status',seller_id:s.id,status:'rejected'})}>Reject</button></div></td></tr>)}</tbody></table>{!data.sellers?.length&&<p className="market-admin-muted">No seller applications.</p>}</section>}
 {tab==='payments'&&<section className="market-admin-card"><h2>Advertising payments</h2><p className="market-admin-muted">Verify the M-Pesa transaction in the receiving account before marking a payment as paid.</p><table className="market-admin-table"><thead><tr><th>Seller</th><th>Package</th><th>Amount</th><th>Reference</th><th>Status</th><th>Action</th></tr></thead><tbody>{(data.payments||[]).map(p=><tr key={p.id}><td>{p.display_name}</td><td>{p.package_name}<div className="market-admin-muted">{p.billing_type==='subscription'?'Unlimited · '+p.duration_days+' days':'One product'}</div></td><td>{money(p.amount_kes)}</td><td>{p.payment_reference||'Awaiting reference'}</td><td>{p.payment_status}</td><td><div className="market-admin-actions"><button className="market-admin-btn primary" disabled={busy||!p.payment_reference||p.payment_status==='paid'} onClick={()=>action({action:'verify-listing-payment',payment_id:p.id,status:'paid',payment_reference:p.payment_reference})}>Verify paid</button><button className="market-admin-btn" disabled={busy||p.payment_status==='paid'} onClick={()=>action({action:'verify-listing-payment',payment_id:p.id,status:'failed',note:'Payment not verified'})}>Reject</button></div></td></tr>)}</tbody></table></section>}
 {tab==='products'&&<section className="market-admin-card"><h2>Product review queue</h2><table className="market-admin-table"><thead><tr><th>Product</th><th>Seller</th><th>Price / promotion period</th><th>Payment</th><th>Review status</th><th>Action</th></tr></thead><tbody>{(data.products||[]).map(p=><tr key={p.id}><td><strong>{p.name}</strong><div className="market-admin-muted">{p.category}</div></td><td>{p.seller_name}</td><td>{money(p.price_kes)}{p.original_price_kes&&<div className="market-admin-muted">{p.promotion_active?'Promotion active':'Promotion scheduled / ended'} · Promo {money(p.promotion_price_kes)} · Regular {money(p.original_price_kes)} · {new Date(p.promotion_starts_at).toLocaleString('en-KE')} – {new Date(p.promotion_ends_at).toLocaleString('en-KE')}</div>}</td><td>{p.listing_payment_status}</td><td>{p.listing_status}</td><td><div className="market-admin-actions"><button className="market-admin-btn primary" disabled={busy||p.listing_payment_status!=='paid'} onClick={()=>action({action:'product-decision',product_id:p.id,status:'approved'})}>Approve</button><button className="market-admin-btn" disabled={busy} onClick={()=>action({action:'product-decision',product_id:p.id,status:'rejected',note:'Listing did not meet marketplace requirements.'})}>Reject</button></div></td></tr>)}</tbody></table></section>}
 {tab==='fulfilment'&&<section className="market-admin-card"><h2>Seller fulfilment progress</h2><p className="market-admin-muted">Review seller delivery updates before marking the overall customer order completed in the main admin orders page. Commission becomes withdrawable only after overall completion and confirmed payment.</p><table className="market-admin-table"><thead><tr><th>Order</th><th>Seller</th><th>Customer</th><th>Seller progress</th><th>Overall order</th><th>Payment</th></tr></thead><tbody>{(data.sellerOrders||[]).map(o=><tr key={o.id}><td>{o.order_number}</td><td>{o.seller_name}</td><td>{o.customer_name}<div className="market-admin-muted">{o.phone}</div></td><td>{o.seller_status}</td><td>{o.order_status}</td><td>{o.payment_status}</td></tr>)}</tbody></table>{!data.sellerOrders?.length&&<p className="market-admin-muted">No seller fulfilment records yet.</p>}</section>}{tab==='ledger'&&<section className="market-admin-card"><h2>10% commission ledger</h2><table className="market-admin-table"><thead><tr><th>Order</th><th>Seller</th><th>Gross sales</th><th>Admin 10%</th><th>Seller 90%</th><th>Payout status</th></tr></thead><tbody>{(data.ledger||[]).map(l=><tr key={l.id}><td>{l.order_number}</td><td>{l.seller_name}</td><td>{money(l.gross_sales_kes)}</td><td><strong>{money(l.commission_kes)}</strong></td><td>{money(l.seller_amount_kes)}</td><td>{l.payout_status}</td></tr>)}</tbody></table></section>}
 {tab==='payouts'&&<section className="market-admin-card"><h2>Seller withdrawal requests</h2><p className="market-admin-muted">Approve a request, send the payout manually through M-Pesa, then record the M-Pesa transaction reference as paid.</p><table className="market-admin-table"><thead><tr><th>Seller</th><th>Amount</th><th>Send to</th><th>Status</th><th>Payment reference</th><th>Action</th></tr></thead><tbody>{(data.payouts||[]).map(p=><tr key={p.id}><td>{p.display_name}</td><td>{money(p.amount_kes)}</td><td>{p.phone}</td><td>{p.status}</td><td><input className="market-admin-input" value={refs[p.id]||p.payment_reference||''} onChange={e=>setRefs(x=>({...x,[p.id]:e.target.value}))} placeholder="M-Pesa code"/></td><td><div className="market-admin-actions"><button className="market-admin-btn" disabled={busy||p.status!=='pending'} onClick={()=>action({action:'payout-decision',payout_id:p.id,status:'approved'})}>Approve</button><button className="market-admin-btn primary" disabled={busy||!refs[p.id]||p.status==='paid'} onClick={()=>action({action:'payout-decision',payout_id:p.id,status:'paid',payment_reference:refs[p.id]})}>Mark paid</button><button className="market-admin-btn" disabled={busy||p.status==='paid'} onClick={()=>action({action:'payout-decision',payout_id:p.id,status:'rejected',note:'Payout request rejected'})}>Reject</button></div></td></tr>)}</tbody></table></section>}
 </>}
 </div></main>
}
createRoot(document.getElementById('root')).render(<MarketplaceAdmin/>);
