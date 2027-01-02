import React from 'react';
import { Eye, Save, RotateCcw } from 'lucide-react';

const defaults={layout:'80mm',accent:'#173b2b',heading:'SALES RECEIPT',footer:'Thank you for shopping with ShoeShopKenya!',return_policy:'Please contact us if you need help with your order.',logo_url:'',show_customer:true,show_phone:true,show_delivery:true,show_payment:true,show_reference:true};
const money=n=>'KSh '+Number(n||0).toLocaleString('en-KE');
export const defaultReceiptDesign=defaults;
export default function ReceiptDesigner({value=defaults,onChange=()=>{},onSave=()=>{},busy=false}){
 const d={...defaults,...(value||{})};
 const set=(key,next)=>onChange({...d,[key]:next});
 return <div className="admin-panel">
  <div className="admin-section-heading"><div><h2>Receipt design</h2><p>Design the official ShoeShopKenya receipt. This design is used whenever an official receipt is generated; it does not change the original order or payment record.</p></div><span className="admin-status-pill">Owner controlled</span></div>
  <div className="receipt-designer-grid">
   <form className="admin-product-form receipt-designer-controls" onSubmit={e=>{e.preventDefault();onSave(d)}}>
    <h3>Brand & layout</h3>
    <label>Receipt format<select value={d.layout} onChange={e=>set('layout',e.target.value)}><option value="80mm">80mm thermal receipt</option><option value="a4">A4 invoice / receipt</option></select></label>
    <label>Accent colour<input type="color" value={d.accent} onChange={e=>set('accent',e.target.value)}/></label>
    <label>Logo image URL<input type="url" placeholder="https://..." value={d.logo_url} onChange={e=>set('logo_url',e.target.value)}/><small>Use a secure HTTPS image URL. ShoeShopKenya branding remains visible even without a logo.</small></label>
    <label>Receipt heading<input maxLength="60" value={d.heading} onChange={e=>set('heading',e.target.value)}/></label>
    <h3>Receipt information</h3>
    { [['show_customer','Customer name'],['show_phone','Customer phone'],['show_delivery','Delivery details'],['show_payment','Payment method and status'],['show_reference','Order and receipt reference']].map(([key,label])=><label className="admin-check" key={key}><input type="checkbox" checked={Boolean(d[key])} onChange={e=>set(key,e.target.checked)}/>{label}</label>)}
    <label>Return / support policy<textarea rows="3" maxLength="500" value={d.return_policy} onChange={e=>set('return_policy',e.target.value)}/></label>
    <label>Footer message<textarea rows="2" maxLength="240" value={d.footer} onChange={e=>set('footer',e.target.value)}/></label>
    <div className="admin-form-actions"><button className="admin-primary" disabled={busy}><Save size={16}/>{busy?'Saving…':'Save receipt design'}</button><button type="button" className="admin-secondary" onClick={()=>onChange(defaults)}><RotateCcw size={15}/>Reset preview</button></div>
   </form>
   <section className="receipt-preview-wrap"><div className="receipt-preview-toolbar"><span><Eye size={16}/> LIVE PREVIEW</span><small>Sample data · not a real transaction</small></div>
    <article className={'owner-receipt-paper '+(d.layout==='a4'?'a4':'thermal')} style={{'--receipt-accent':d.accent}}>
     <header className="owner-receipt-head">{d.logo_url&&<img src={d.logo_url} alt="Shop logo" onError={e=>{e.currentTarget.style.display='none'}}/>}<strong>SHOESHOPKENYA</strong><small>shoeshopkenya.co.ke</small><b>{d.heading||'SALES RECEIPT'}</b></header>
     {d.show_reference&&<div className="owner-receipt-meta"><span>Receipt: SS-DEMO-00001</span><span>Order: DEMO-00001</span></div>}
     <div className="owner-receipt-meta"><span>Date: {new Date().toLocaleDateString('en-KE')}</span>{d.show_customer&&<span>Customer: Sample Customer</span>}{d.show_phone&&<span>Phone: 07XX XXX XXX</span>}{d.show_delivery&&<span>Delivery: Nairobi</span>}</div>
     <table><thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead><tbody><tr><td>Bata Shoes<br/><small>Size 42 · Black</small></td><td>1</td><td>{money(1200)}</td></tr><tr><td>Delivery</td><td>1</td><td>{money(150)}</td></tr></tbody></table>
     <div className="owner-receipt-total"><span>TOTAL</span><strong>{money(1350)}</strong></div>
     {d.show_payment&&<div className="owner-receipt-payment">PAYMENT STATUS: <b>PAID (DEMO)</b><br/><small>Payment method: M-Pesa · Ref: DEMO12345</small></div>}
     {d.return_policy&&<p className="owner-receipt-policy">{d.return_policy}</p>}
     <footer>{d.footer}<br/><b>SHOESHOPKENYA.CO.KE</b></footer>
    </article>
    <p className="receipt-preview-note">The preview uses sample values. Actual receipts will use verified order details and the real payment status.</p>
   </section>
  </div>
 </div>;
}
