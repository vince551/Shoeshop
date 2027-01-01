import React from 'react';
function LineTrend({title,description,items,valueKey,formatValue}) {
 const width=640,height=220,left=48,right=18,top=18,bottom=48;
 const values=items.map(item=>Number(item[valueKey])||0);
 const max=Math.max(1,...values);
 const x=index=>items.length<2?width/2:left+index*(width-left-right)/(items.length-1);
 const y=value=>top+(height-top-bottom)*(1-value/max);
 const points=items.map((item,index)=>x(index)+','+y(Number(item[valueKey])||0)).join(' ');
 return <div className="seller-trend-chart">
  <div className="seller-trend-chart-heading"><strong>{title}</strong><small className="seller-muted">{description}</small></div>
  {items.length?<svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title+' line graph'} style={{width:'100%',height:'auto',display:'block',overflow:'visible'}}>
   {[0,.5,1].map((ratio,index)=><g key={index}><line x1={left} x2={width-right} y1={top+(height-top-bottom)*ratio} y2={top+(height-top-bottom)*ratio} stroke="#e7e3da" strokeDasharray="4 5"/><text x={left-8} y={top+(height-top-bottom)*ratio+4} textAnchor="end" fontSize="10" fill="#77796f">{formatValue(max*(1-ratio))}</text></g>)}
   <polyline points={points} fill="none" stroke="#a8753e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
   {items.map((item,index)=><g key={item.month||index}><circle cx={x(index)} cy={y(values[index])} r="5" fill="#a8753e" stroke="#fff" strokeWidth="2"><title>{item.month}: {formatValue(values[index])}</title></circle><text x={x(index)} y={height-18} textAnchor="middle" fontSize="10" fill="#77796f">{item.month}</text></g>)}
  </svg>:<p className="seller-muted">Trend data will appear after activity is recorded.</p>}
 </div>;
}

export default function SellerAnalytics({data,money}) {
 const a=data?.analytics||{}, months=a.monthly_sales||[], top=a.top_products||[], products=data?.products||[], orders=data?.orders||[];
 const paid=orders.filter(o=>o.payment_status==='paid'), unpaid=orders.filter(o=>o.payment_status!=='paid');
 const low=products.reduce((n,p)=>n+(p.variants?.length?p.variants.filter(v=>Number(v.stock_quantity)<=5).length:(p.stock_quantity!=null&&Number(p.stock_quantity)<=5?1:0)),0);
 const max=Math.max(1,...months.map(m=>Number(m.gross_sales_kes)||0)), nominations=data?.campaignNominations||[];
 const fmt=money||((v)=>'KSh '+Number(v||0).toLocaleString('en-KE'));
 return <div className="seller-analytics">
 <section className="seller-panel"><div className="seller-row" style={{justifyContent:'space-between',flexWrap:'wrap'}}><div><h3>Business performance</h3><p className="seller-muted">Confirmed paid sales only. Unpaid orders never count as revenue.</p></div><span className="seller-pill">Paid sales only</span></div>
 <div className="seller-grid">
 <div className="seller-stat"><div className="seller-muted">Confirmed revenue</div><h2>{fmt(data?.earnings?.paid_sales_kes)}</h2></div>
 <div className="seller-stat"><div className="seller-muted">Paid orders</div><h2>{data?.earnings?.paid_orders||0}</h2></div>
 <div className="seller-stat"><div className="seller-muted">All seller orders</div><h2>{a.total_orders||0}</h2></div>
 <div className="seller-stat"><div className="seller-muted">Awaiting payment</div><h2>{unpaid.length}</h2><small className="seller-muted">Excluded from revenue</small></div></div></section>
 <section className="seller-panel"><h3>Sales trends · Last 6 months</h3><p className="seller-muted">Track confirmed revenue and paid order volume month by month. Unpaid orders are excluded.</p>
  <div className="seller-trend-grid">
   <LineTrend title="Paid sales revenue" description="KES confirmed by sellers" items={months} valueKey="gross_sales_kes" formatValue={value=>fmt(value)}/>
   <LineTrend title="Paid orders" description="Number of confirmed orders" items={months} valueKey="paid_orders" formatValue={value=>Number(value||0).toLocaleString('en-KE')}/>
  </div>
 </section>
 <section className="seller-panel"><h3>Best-selling products</h3><p className="seller-muted">Ranked by confirmed paid sales.</p>{top.length?<div className="seller-table-wrap"><table className="seller-table"><thead><tr><th>Product</th><th>Pairs sold</th><th>Paid sales</th></tr></thead><tbody>{top.map(p=><tr key={p.id}><td>{p.name}</td><td>{p.units_sold}</td><td>{fmt(p.gross_sales_kes)}</td></tr>)}</tbody></table></div>:<p className="seller-muted">Your bestsellers will appear after your first paid order.</p>}</section>
 <section className="seller-panel"><h3>Orders & fulfilment</h3><div className="seller-grid">
 <div className="seller-stat"><div className="seller-muted">Awaiting acceptance</div><h2>{a.pending_orders||0}</h2></div><div className="seller-stat"><div className="seller-muted">Being fulfilled</div><h2>{a.processing_orders||0}</h2></div><div className="seller-stat"><div className="seller-muted">Delivered</div><h2>{a.delivered_orders||0}</h2></div><div className="seller-stat"><div className="seller-muted">Cancelled</div><h2>{a.cancelled_orders||0}</h2></div></div><p className="seller-muted">{paid.length} paid and {unpaid.length} awaiting payment in the loaded order list.</p></section>
 <section className="seller-panel"><h3>Inventory & campaign health</h3><div className="seller-grid"><div className="seller-stat"><div className="seller-muted">Catalogue products</div><h2>{products.length}</h2></div><div className="seller-stat"><div className="seller-muted">Low / out-of-stock options</div><h2>{low}</h2></div><div className="seller-stat"><div className="seller-muted">Campaign nominations</div><h2>{nominations.length}</h2></div><div className="seller-stat"><div className="seller-muted">Approved campaign deals</div><h2>{nominations.filter(n=>n.status==='approved').length}</h2></div></div><p className="seller-muted">Open My products to inspect each shoe size, colour and stock quantity.</p></section>
 </div>;
}