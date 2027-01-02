import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertCircle, Headset, ArrowDownRight, ArrowLeft, ArrowRight, Bell, Check,
  CheckCircle2, ChevronDown, CircleDollarSign, Clock3, CreditCard, LayoutDashboard,
  LogOut, Menu, Package, PackageCheck, RefreshCw, Search, ShieldCheck, Star, Store, Megaphone,
  Truck, Users, Wallet, X
} from 'lucide-react';
import './styles.css';
import './MarketplaceAdmin.css';

const money = value => 'KSh ' + Number(value || 0).toLocaleString('en-KE');
const dateTime = value => value ? new Date(value).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const statusText = value => String(value || 'pending').replaceAll('_', ' ');
const normal = value => String(value || '').toLowerCase();
const paymentDetails = seller => Object.keys(seller.pending_payment_details || {}).length
  ? seller.pending_payment_details
  : (seller.payment_details || {});

function MarketplaceTrendChart({title,description,items,valueKey,formatValue}) {
  const width=620,height=220,left=54,right=18,top=18,bottom=42;
  const values=(items||[]).map(item=>Number(item[valueKey])||0);
  const max=Math.max(1,...values);
  const x=index=>values.length<2?width/2:left+index*(width-left-right)/(values.length-1);
  const y=value=>top+(height-top-bottom)*(1-value/max);
  const points=values.map((value,index)=>x(index)+','+y(value)).join(' ');
  return <section className="market-v2-panel market-v2-trend-card">
    <div className="market-v2-panel-heading"><div><h3>{title}</h3><p>{description}</p></div></div>
    {values.length?<svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title+' line graph'} className="market-v2-trend-svg">
      {[0,.5,1].map((ratio,index)=><g key={index}><line x1={left} x2={width-right} y1={top+(height-top-bottom)*ratio} y2={top+(height-top-bottom)*ratio} stroke="currentColor" opacity=".13" strokeDasharray="4 5"/><text x={left-9} y={top+(height-top-bottom)*ratio+4} textAnchor="end" fontSize="10" fill="currentColor" opacity=".65">{formatValue(max*(1-ratio))}</text></g>)}
      <polyline points={points} fill="none" stroke="#a8753e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
      {values.map((value,index)=><g key={index}><circle cx={x(index)} cy={y(value)} r="5" fill="#a8753e" stroke="white" strokeWidth="2"><title>{items[index].month}: {formatValue(value)}</title></circle><text x={x(index)} y={height-14} textAnchor="middle" fontSize="11" fill="currentColor" opacity=".7">{items[index].month}</text></g>)}
    </svg>:<p>No paid marketplace sales recorded yet.</p>}
  </section>;
}

function Status({ value }) {
  const state = normal(value);
  const tone = ['approved', 'paid', 'completed', 'active', 'accepted'].includes(state) ? 'good'
    : ['pending', 'processing', 'quoted', 'under_review'].includes(state) ? 'waiting'
    : ['rejected', 'suspended', 'failed', 'cancelled', 'declined'].includes(state) ? 'bad' : 'neutral';
  return <span className={'market-v2-status ' + tone}><i />{statusText(value)}</span>;
}

function Metric({ label, value, detail, icon: Icon, tone = 'ink', onClick }) {
  return <button type="button" className={'market-v2-metric ' + tone} onClick={onClick} disabled={!onClick}>
    <span className="market-v2-metric-icon"><Icon size={18} /></span>
    <span className="market-v2-metric-label">{label}</span>
    <strong>{value}</strong>
    <small>{detail}</small>
  </button>;
}

function EmptyState({ title, detail }) {
  return <div className="market-v2-empty"><span><CheckCircle2 size={22} /></span><strong>{title}</strong><p>{detail}</p></div>;
}

function MarketplaceAdmin({ embedded = false }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('overview');
  const [mobileNav, setMobileNav] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [expandedSeller, setExpandedSeller] = useState(null);
  const [planDrafts, setPlanDrafts] = useState({});
  const [planLimitDrafts, setPlanLimitDrafts] = useState({});
  const [planNameDrafts, setPlanNameDrafts] = useState({});
  const [planDurationDrafts, setPlanDurationDrafts] = useState({});
  const [newPlan, setNewPlan] = useState({name:'',fee_kes:'',product_limit:'20',duration_days:'30'});
  const [offerDrafts, setOfferDrafts] = useState({});
  const [reviewNotes, setReviewNotes] = useState({});
  const [supportDrafts,setSupportDrafts]=useState({});
  const [refundDrafts,setRefundDrafts]=useState({});
  const [newCampaign,setNewCampaign]=useState(()=>{const start=new Date(Date.now()+86400000),end=new Date(Date.now()+8*86400000);const local=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);return{name:'',description:'',starts_at:local(start),ends_at:local(end),minimum_discount_percent:'5',maximum_discount_percent:'70'};});
  const pageSize = 8;

  const load = async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin?resource=marketplace', { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.href = '/login?owner=1';
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Could not load marketplace administration.');
      setData(result);
    } catch (e) {
      setError(e.message || 'Marketplace administration is temporarily unavailable.');
    } finally {
      if (!quiet) setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { setPage(1); }, [tab, query, filter]);

  const action = async (body, success = 'Changes saved successfully.') => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/admin?resource=marketplace', {
        method: 'PATCH', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'That action could not be completed.');
      await load(true);
      setNotice(success);
      return true;
    } catch (e) {
      setError(e.message || 'That action could not be completed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const recordSellerRefund = async order => {
    const reference=String(refundDrafts[order.id]||'').trim().toUpperCase();
    if(reference.length<6){setError('Enter the M-Pesa refund transaction reference.');return;}
    const ok=await action({action:'seller-order-refund',seller_order_id:order.id,refund_reference:reference,note:'Seller refund independently confirmed by ShoeShop administrator.'},'Seller refund recorded and customer notified.');
    if(ok)setRefundDrafts(current=>({...current,[order.id]:''}));
  };

  const logout = async () => {
    setBusy(true);
    try {
      const response = await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin' });
      if (!response.ok) throw new Error('Could not sign out. Try again.');
      window.location.href = '/login?owner=1';
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const nav = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'sellers', label: 'Seller accounts', icon: Users, count: (data?.sellers || []).filter(s => !['approved', 'rejected', 'suspended'].includes(normal(s.status))).length },
    { id: 'products', label: 'Product review', icon: Package, count: (data?.products || []).filter(p => !['approved', 'rejected', 'suspended'].includes(normal(p.listing_status))).length },
    { id: 'campaigns', label: 'Campaigns & flash deals', icon: Megaphone, count: (data?.campaignProducts || []).filter(p => p.status==='pending').length },
    { id: 'reviews', label: 'Customer reviews', icon: Star, count: (data?.reviews || []).filter(r => normal(r.status)==='pending').length },
    { id: 'payments', label: 'Listing payments', icon: CreditCard, count: (data?.payments || []).filter(p => !['paid', 'failed'].includes(normal(p.payment_status))).length },
    { id: 'fulfilment', label: 'Seller orders', icon: Truck },
    { id: 'plans', label: 'Listing plans', icon: Wallet },
    { id: 'support', label: 'Customer support', icon: Headset, count: (data?.escalatedConversations || []).length },
    { id: 'notifications', label: 'Notifications', icon: Bell, count: data?.adminNotificationCount || 0 },
    { id: 'audit', label: 'Activity history', icon: Activity }
  ];

  const sellers = data?.sellers || [];
  const products = data?.products || [];
  const payments = data?.payments || [];
  const sellerOrders = data?.sellerOrders || [];
  const notifications = data?.adminNotifications || [];
  const pendingSellers = sellers.filter(s => !['approved', 'rejected', 'suspended'].includes(normal(s.status)));
  const pendingProducts = products.filter(p => !['approved', 'rejected', 'suspended'].includes(normal(p.listing_status)));
  const pendingPayments = payments.filter(p => !['paid', 'failed'].includes(normal(p.payment_status)));
  const awaitingSellerPayment = sellerOrders.filter(o => ['pending','failed'].includes(normal(o.payment_status)) && normal(o.seller_status) !== 'cancelled');
  const subscriptionHealth = data?.subscriptionHealth || {};
  const expiringSubscriptions = data?.expiringSubscriptions || [];
  const payoutRequests = data?.payoutRequests || [];
  const commissionSummary = data?.commissionSummary || {};


  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = [];
    if (tab === 'sellers') rows = sellers.filter(s => (!q || [s.display_name, s.email, s.phone, s.status].some(v => String(v || '').toLowerCase().includes(q))) && (filter === 'all' || normal(s.status) === filter));
    if (tab === 'products') rows = products.filter(p => (!q || [p.name, p.category, p.seller_name, p.listing_status].some(v => String(v || '').toLowerCase().includes(q))) && (filter === 'all' || normal(p.listing_status) === filter));
    if (tab === 'payments') rows = payments.filter(p => (!q || [p.display_name, p.package_name, p.payment_reference, p.payment_status].some(v => String(v || '').toLowerCase().includes(q))) && (filter === 'all' || normal(p.payment_status) === filter));
    if (tab === 'fulfilment') rows = sellerOrders.filter(o => (!q || [o.order_number, o.seller_name, o.customer_name, o.phone, o.payment_reference, o.refund_reference].some(v => String(v || '').toLowerCase().includes(q))) && (filter === 'all' || normal(o.seller_status) === filter || normal(o.payment_status) === filter));
    return rows;
  }, [tab, query, filter, sellers, products, payments, sellerOrders]);

  const pagedRows = filteredRows.slice(0, page * pageSize);
  const showSearch = ['sellers', 'products', 'payments', 'fulfilment'].includes(tab);
  const currentTitle = nav.find(item => item.id === tab)?.label || 'Overview';

  const renderOverview = () => <div className="market-v2-page">
    <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">MARKETPLACE CONTROL CENTRE</span><h2>Good work starts with a clear view.</h2><p>Monitor shop applications, listings, payments and seller fulfilment from one place.</p></div><button className="market-v2-button secondary" onClick={() => load()} disabled={loading}><RefreshCw size={15} /> Refresh data</button></div>
    <div className="market-v2-metrics">
      <Metric label="Seller applications" value={pendingSellers.length} detail="Waiting for your review" icon={Users} tone="copper" onClick={() => setTab('sellers')} />
      <Metric label="Products to review" value={pendingProducts.length} detail="Listings awaiting approval" icon={Package} onClick={() => setTab('products')} />
      <Metric label="Listing payments" value={pendingPayments.length} detail="References to verify" icon={CreditCard} onClick={() => setTab('payments')} />
      <Metric label="Seller payments pending" value={awaitingSellerPayment.length} detail="Awaiting seller confirmation" icon={Wallet} onClick={() => setTab('fulfilment')} />
    </div>
    <div className="market-v2-trend-grid">
      <MarketplaceTrendChart title="Paid marketplace sales" description="Monthly revenue paid directly to independent sellers · KSh" items={data?.salesTrend||[]} valueKey="revenue_kes" formatValue={value=>Number(value||0).toLocaleString('en-KE')}/>
      <MarketplaceTrendChart title="Confirmed seller orders" description="Monthly paid marketplace orders" items={data?.salesTrend||[]} valueKey="paid_orders" formatValue={value=>Number(value||0).toLocaleString('en-KE')}/>
    </div>
    <div className="market-v2-overview-grid">
      <section className="market-v2-panel market-v2-priority">
        <div className="market-v2-panel-heading"><div><span className="market-v2-eyebrow">YOUR ATTENTION</span><h3>Priority queue</h3></div><span className="market-v2-count">{pendingSellers.length + pendingProducts.length + pendingPayments.length}</span></div>
        {[
          { label: 'Approve new shops', count: pendingSellers.length, description: 'Review seller identity, contact and payment details.', tab: 'sellers', icon: Store },
          { label: 'Review new products', count: pendingProducts.length, description: 'Check product quality, information and listing eligibility.', tab: 'products', icon: PackageCheck },
          { label: 'Verify listing fees', count: pendingPayments.length, description: 'Match submitted M-Pesa references before activating access.', tab: 'payments', icon: CircleDollarSign }
        ].map(item => <button className="market-v2-queue-row" key={item.tab} onClick={() => setTab(item.tab)}><span className="market-v2-queue-icon"><item.icon size={18} /></span><span className="market-v2-queue-copy"><strong>{item.label}</strong><small>{item.description}</small></span><b>{item.count}</b><ArrowRight size={16} /></button>)}
        {!pendingSellers.length && !pendingProducts.length && !pendingPayments.length && <EmptyState title="All caught up" detail="There are no outstanding approvals or listing payments to review." />}
      </section>
      <section className="market-v2-panel">
        <div className="market-v2-panel-heading"><div><span className="market-v2-eyebrow">MARKETPLACE ACTIVITY</span><h3>Latest notifications</h3></div><button className="market-v2-text-button" onClick={() => setTab('notifications')}>View all <ArrowRight size={14} /></button></div>
        {notifications.slice(0, 5).map(item => <div className="market-v2-activity-row" key={item.id}><span className="market-v2-activity-dot" /><div><strong>{item.title}</strong><p>{item.message}</p><small>{dateTime(item.created_at)}</small></div>{!item.read_at && <span className="market-v2-new">NEW</span>}</div>)}
        {!notifications.length && <EmptyState title="No activity yet" detail="New seller applications, payment references and product submissions will appear here." />}
      </section>
    </div>
    <section className="market-v2-panel market-v2-finance-panel"><div><span className="market-v2-eyebrow">PAID SELLER SALES</span><h3>{money(data?.totals?.marketplace_sales)}</h3><p>Paid marketplace product sales, paid directly to sellers. This is not ShoeShop revenue or money held by ShoeShop.</p></div><div className="market-v2-finance-side"><div><strong>{data?.totals?.paid_seller_orders || 0}</strong><small>Seller orders marked paid</small></div><div><strong>{data?.totals?.awaiting_payment || 0}</strong><small>Awaiting seller confirmation</small></div></div></section>
    <div className="market-v2-operations-grid">
      <section className="market-v2-panel market-v2-operations-panel">
        <div className="market-v2-panel-heading"><div><span className="market-v2-eyebrow">SELLER ACCESS</span><h3>Subscription health</h3></div><span className="market-v2-summary-chip">{Number(subscriptionHealth.active||0)} active</span></div>
        <div className="market-v2-operations-stats">
          <div><strong>{Number(subscriptionHealth.expiring_7_days||0)}</strong><small>Expire within 7 days</small></div>
          <div><strong>{Number(subscriptionHealth.expired_not_closed||0)}</strong><small>Past expiry, still marked active</small></div>
        </div>
        <div className="market-v2-operations-list">
          {expiringSubscriptions.slice(0,6).map(item=><div className="market-v2-operations-row" key={item.id}><div><strong>{item.display_name}</strong><small>{item.plan_code} · Expires {dateTime(item.expires_at)}</small></div><span className={new Date(item.expires_at)<=new Date()? 'market-v2-ops-warning':'market-v2-ops-neutral'}>{new Date(item.expires_at)<=new Date()?'Expired':'Expiring'}</span></div>)}
          {!expiringSubscriptions.length&&<EmptyState title="No upcoming expiries" detail="Active subscriptions due within 14 days will appear here."/>}
        </div>
      </section>
      <section className="market-v2-panel market-v2-operations-panel">
        <div className="market-v2-panel-heading"><div><span className="market-v2-eyebrow">SELLER SETTLEMENTS</span><h3>Payout requests</h3></div><span className="market-v2-summary-chip">{payoutRequests.length} in queue</span></div>
        <div className="market-v2-operations-stats">
          <div><strong>{payoutRequests.filter(item=>item.status==='pending').length}</strong><small>Awaiting review</small></div>
          <div><strong>{money(payoutRequests.reduce((sum,item)=>sum+Number(item.amount_kes||0),0))}</strong><small>Queue value</small></div>
        </div>
        <div className="market-v2-operations-list">
          {payoutRequests.slice(0,6).map(item=><div className="market-v2-operations-row" key={item.id}><div><strong>{item.display_name}</strong><small>{money(item.amount_kes)} · {item.phone}</small></div><span className="market-v2-ops-neutral">{statusText(item.status)}</span></div>)}
          {!payoutRequests.length&&<EmptyState title="No payout requests" detail="Seller settlement requests awaiting action will appear here."/>}
        </div>
      </section>
      <section className="market-v2-panel market-v2-operations-panel market-v2-commission-panel">
        <div className="market-v2-panel-heading"><div><span className="market-v2-eyebrow">MARKETPLACE FINANCE</span><h3>Commission & seller balances</h3></div><span className="market-v2-summary-chip">Ledger</span></div>
        <div className="market-v2-operations-stats">
          <div><strong>{money(commissionSummary.commission_earned)}</strong><small>Recorded ShoeShop commission</small></div>
          <div><strong>{money(commissionSummary.held_amount)}</strong><small>Seller funds held</small></div>
          <div><strong>{money(commissionSummary.eligible_amount)}</strong><small>Eligible for payout</small></div>
          <div><strong>{money(commissionSummary.in_payout_amount)}</strong><small>In payout process</small></div>
        </div>
        <p className="market-v2-operations-note">Seller balances are tracked separately from ShoeShop PayBill receipts. Commission figures exclude refunded and disputed ledger entries.</p>
      </section>
    </div>
  </div>;

  const renderSellers = () => <div className="market-v2-page">
    <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">SELLER NETWORK</span><h2>Seller accounts</h2><p>Review applications, verify seller payment details and manage marketplace access.</p></div><span className="market-v2-summary-chip">{pendingSellers.length} awaiting review</span></div>
    <div className="market-v2-panel market-v2-table-panel"><div className="market-v2-panel-heading"><div><h3>All seller applications</h3><p>{sellers.length} seller accounts in the current result set</p></div></div>
      <div className="market-v2-table-scroll"><table><thead><tr><th>Shop</th><th>Contact</th><th>Products</th><th>Application</th><th>Payment details</th><th>Actions</th></tr></thead><tbody>
      {pagedRows.map(s => <React.Fragment key={s.id}><tr><td><strong>{s.display_name}</strong><small>{s.email || 'Email not supplied'}</small><button className="market-v2-inline-link" onClick={() => setExpandedSeller(expandedSeller === s.id ? null : s.id)}>{expandedSeller === s.id ? 'Hide application details' : 'View application details'}</button></td><td>{s.phone || '—'}</td><td>{s.product_count || 0}</td><td><Status value={s.status} /><small>Applied {dateTime(s.created_at)}</small></td><td>{s.pending_payment_details&&Object.keys(s.pending_payment_details).length>0?<><Status value="pending"/><small>Replacement awaiting review · current approved destination remains active</small></>:<><Status value={s.payment_details_status || 'pending'} /><small>{paymentDetails(s).mpesa_number || paymentDetails(s).pochi_number || paymentDetails(s).till_number || paymentDetails(s).paybill_number || paymentDetails(s).bank_account || 'No payment method'}</small></>}</td><td><div className="market-v2-actions">
        <button className="market-v2-button success" disabled={busy || normal(s.status) === 'approved'} onClick={() => action({ action: 'seller-status', seller_id: s.id, status: 'approved' }, 'Seller account approved.')}>Approve</button>
        <button className="market-v2-button secondary" disabled={busy || normal(s.status) === 'suspended'} onClick={() => action({ action: 'seller-status', seller_id: s.id, status: 'suspended' }, 'Seller account suspended.')}>Suspend</button>
        <button className="market-v2-button danger" disabled={busy || normal(s.status) === 'rejected'} onClick={() => action({ action: 'seller-status', seller_id: s.id, status: 'rejected' }, 'Seller application rejected.')}>Reject</button>
      </div>{s.pending_payment_details && Object.keys(s.pending_payment_details).length > 0 && <div className="market-v2-actions market-v2-sub-actions"><button className="market-v2-button secondary" disabled={busy} onClick={() => action({ action: 'seller-payment-details-decision', seller_id: s.id, status: 'approved' }, 'Seller payment details approved.')}>Approve payment details</button><button className="market-v2-button danger" disabled={busy} onClick={() => action({ action: 'seller-payment-details-decision', seller_id: s.id, status: 'rejected' }, 'Seller payment details rejected.')}>Reject details</button></div>}</td></tr>
      {expandedSeller === s.id && <tr className="market-v2-expanded-row"><td colSpan="6"><div className="market-v2-seller-details"><div><span>Seller description</span><p>{s.bio || 'No shop description supplied.'}</p></div><div><span>Terms acceptance</span><p>{s.terms_accepted_at ? 'Accepted ' + dateTime(s.terms_accepted_at) : 'No acceptance timestamp recorded'} · {s.terms_version || 'Version not recorded'}</p></div><div><span>Currently active payment recipient</span><p>{s.payment_details?.account_name || 'Not supplied'}{s.payment_details?.mpesa_number?' · '+s.payment_details.mpesa_number:''}{s.payment_details?.till_number?' · Till '+s.payment_details.till_number:''}{s.payment_details?.paybill_number?' · Paybill '+s.payment_details.paybill_number:''}</p></div>{s.pending_payment_details&&Object.keys(s.pending_payment_details).length>0&&<div><span>Proposed replacement awaiting review</span><p>{JSON.stringify(s.pending_payment_details,null,2)}</p></div>}<div><span>Approved payment method details</span><p>{JSON.stringify(s.payment_details||{}, null, 2)}</p></div></div></td></tr>}</React.Fragment>)}
      </tbody></table></div>
      {!pagedRows.length && <EmptyState title="No seller accounts found" detail="Try changing the search or status filter." />}
      {pagedRows.length < filteredRows.length && <div className="market-v2-table-footer"><span>Showing {pagedRows.length} of {filteredRows.length}</span><button className="market-v2-button secondary" onClick={() => setPage(p => p + 1)}>Load more</button></div>}
    </div>
  </div>;

  const renderProducts = () => <div className="market-v2-page">
    <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">CATALOGUE QUALITY</span><h2>Product review</h2><p>Approve eligible, paid listings and keep the public catalogue trustworthy.</p></div><span className="market-v2-summary-chip">{pendingProducts.length} awaiting review</span></div>
    <div className="market-v2-panel market-v2-table-panel"><div className="market-v2-table-scroll"><table><thead><tr><th>Product</th><th>Seller</th><th>Price</th><th>Available stock</th><th>Listing fee</th><th>Review status</th><th>Decision</th></tr></thead><tbody>
    {pagedRows.map(p => <tr key={p.id}><td><strong>{p.name}</strong><small>{p.category} · Submitted {dateTime(p.created_at)}</small></td><td>{p.seller_name}</td><td><strong>{money(p.price_kes)}</strong>{p.original_price_kes && <small>Regular {money(p.original_price_kes)} · {p.promotion_active ? 'Promotion active' : 'Promotion scheduled/ended'}</small>}</td><td>{p.variant_stock_quantity!==null&&p.variant_stock_quantity!==undefined?<><strong>{p.variant_stock_quantity} pairs</strong><small>Across size/colour options</small></>:p.stock_quantity===null||p.stock_quantity===undefined?'Not tracked':<><strong>{p.stock_quantity} pairs</strong><small>{Number(p.stock_quantity)===0?'Out of stock':Number(p.stock_quantity)<=5?'Low stock':'In stock'}</small></>}</td><td><Status value={p.listing_payment_status} /></td><td><Status value={p.listing_status} />{p.listing_review_note && <small>{p.listing_review_note}</small>}</td><td><div className="market-v2-actions"><input aria-label={'Review note for ' + p.name} placeholder="Optional review note" value={reviewNotes[p.id] ?? ''} onChange={e => setReviewNotes(v => ({ ...v, [p.id]: e.target.value }))} /><button className="market-v2-button success" disabled={busy || p.listing_payment_status !== 'paid'} onClick={() => action({ action: 'product-decision', product_id: p.id, status: 'approved', note: reviewNotes[p.id] || '' }, 'Product approved for the marketplace.')}>Approve</button><button className="market-v2-button danger" disabled={busy || p.listing_payment_status !== 'paid'} onClick={() => action({ action: 'product-decision', product_id: p.id, status: 'rejected', note: reviewNotes[p.id] || 'Listing did not meet marketplace requirements.' }, 'Product review decision recorded.')}>Reject</button></div></td></tr>)}
    </tbody></table></div>{!pagedRows.length && <EmptyState title="No products found" detail="There are no products matching this search and filter." />}{pagedRows.length < filteredRows.length && <div className="market-v2-table-footer"><span>Showing {pagedRows.length} of {filteredRows.length}</span><button className="market-v2-button secondary" onClick={() => setPage(p => p + 1)}>Load more</button></div>}</div>
  </div>;

  const renderPayments = () => <div className="market-v2-page">
    <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">SELLER ACCESS BILLING</span><h2>Listing payments</h2><p>Verify payments sent to ShoeShop for listing credits and seller subscriptions.</p></div><span className="market-v2-summary-chip">{pendingPayments.length} to verify</span></div>
    <div className="market-v2-panel market-v2-table-panel"><div className="market-v2-table-scroll"><table><thead><tr><th>Seller</th><th>Plan</th><th>Amount</th><th>Transaction reference</th><th>Status</th><th>Verification</th></tr></thead><tbody>
    {pagedRows.map(p => <tr key={p.id}><td><strong>{p.display_name}</strong><small>{dateTime(p.created_at)}</small></td><td>{p.package_name}<small>{p.billing_type === 'subscription' ? 'Subscription · ' + p.duration_days + ' days' : 'Single product listing'}</small></td><td><strong>{money(p.amount_kes)}</strong></td><td>{p.payment_reference || 'Awaiting seller reference'}</td><td><Status value={p.payment_status} /></td><td><div className="market-v2-actions"><button className="market-v2-button success" disabled={busy || !p.payment_reference || p.payment_status === 'paid'} onClick={() => action({ action: 'verify-listing-payment', payment_id: p.id, status: 'paid', payment_reference: p.payment_reference }, 'Listing payment verified.')}>Verify paid</button><button className="market-v2-button danger" disabled={busy || ['paid', 'failed'].includes(normal(p.payment_status))} onClick={() => action({ action: 'verify-listing-payment', payment_id: p.id, status: 'failed', note: 'Payment not verified' }, 'Listing payment marked as not verified.')}>Reject</button></div></td></tr>)}
    </tbody></table></div>{!pagedRows.length && <EmptyState title="No listing payments found" detail="Payment requests will appear here when sellers submit them." />}{pagedRows.length < filteredRows.length && <div className="market-v2-table-footer"><span>Showing {pagedRows.length} of {filteredRows.length}</span><button className="market-v2-button secondary" onClick={() => setPage(p => p + 1)}>Load more</button></div>}</div>
  </div>;

  const renderFulfilment = () => <div className="market-v2-page">
    <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">ORDER OPERATIONS</span><h2>Seller orders</h2><p>Monitor seller fulfilment and payment confirmations without handling seller funds. Record a refund only after confirming the seller has returned the customer's money.</p></div><span className="market-v2-summary-chip">{awaitingSellerPayment.length} awaiting payment confirmation · {sellerOrders.filter(o=>o.delivery_delayed).length} delayed fulfilments</span></div>
    <div className="market-v2-info-banner"><ShieldCheck size={18} /><p>Customers pay each seller directly. Sellers confirm receipt in their own M-Pesa accounts; ShoeShop does not collect, hold, split or pay out these product-sale funds.</p></div>
    <div className="market-v2-panel market-v2-table-panel"><div className="market-v2-table-scroll"><table><thead><tr><th>Order</th><th>Seller</th><th>Customer</th><th>Fulfilment</th><th>Delivery</th><th>Direct payment</th><th>Reference</th><th>Refund</th><th>Order date</th></tr></thead><tbody>
    {pagedRows.map(o => <tr key={o.id}><td><strong>{o.order_number}</strong></td><td>{o.seller_name}</td><td><strong>{o.customer_name}</strong><small>{o.phone}</small></td><td><Status value={o.seller_status} /></td><td>{o.delivery_method? <><strong>{o.delivery_method==='collection'?'Collection':o.delivery_method==='courier'?'Courier':'Seller delivery'}</strong><small>{o.delivery_area||'Area not recorded'} · {money(o.delivery_fee_kes||0)}</small>{o.courier_name&&<small>{o.courier_name} · {o.tracking_reference||'No reference'}</small>}{o.delivery_delayed&&<small style={{color:'#b45309',fontWeight:700}}>Delayed · beyond seller estimate ({o.estimated_days_max} days)</small>}</>:'Not arranged yet'}</td><td><Status value={o.payment_status} /></td><td>{o.payment_reference || 'Awaiting seller confirmation'}</td><td>{normal(o.payment_status)==='paid'?<div style={{minWidth:190,display:'grid',gap:6}}><input aria-label={'Refund reference for '+o.order_number} value={refundDrafts[o.id]||''} onChange={e=>setRefundDrafts(v=>({...v,[o.id]:e.target.value}))} placeholder="M-Pesa refund code" style={{minWidth:0,width:'100%',padding:'8px',border:'1px solid #d8d2c7',borderRadius:7}}/><button className="market-v2-button secondary" disabled={busy||String(refundDrafts[o.id]||'').trim().length<6} onClick={()=>recordSellerRefund(o)}>Record refund</button></div>:normal(o.payment_status)==='refunded'?<><Status value="refunded"/><small>{o.refund_reference||'Refund recorded'}</small></>:'—'}</td><td>{dateTime(o.created_at)}</td></tr>)}
    </tbody></table></div>{!pagedRows.length && <EmptyState title="No seller orders found" detail="Seller order and payment updates will appear here after marketplace purchases." />}{pagedRows.length < filteredRows.length && <div className="market-v2-table-footer"><span>Showing {pagedRows.length} of {filteredRows.length}</span><button className="market-v2-button secondary" onClick={() => setPage(p => p + 1)}>Load more</button></div>}</div>
  </div>;

  const renderCampaigns = () => {
    const dateInput=value=>{if(!value)return '';const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
    const saveStatus=(c,status,open=c.seller_nominations_open)=>action({action:'update-campaign',campaign_id:c.id,name:c.name,description:c.description||'',starts_at:dateInput(c.starts_at),ends_at:dateInput(c.ends_at),minimum_discount_percent:c.minimum_discount_percent,maximum_discount_percent:c.maximum_discount_percent,status,seller_nominations_open:open},'Campaign settings updated.');
    return <div className="market-v2-page">
      <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">PROMOTIONS & MERCHANDISING</span><h2>Campaigns & flash deals</h2><p>Create time-limited marketplace events, invite seller nominations and approve the products that qualify for promotion.</p></div><span className="market-v2-summary-chip">{(data?.campaignProducts||[]).filter(p=>p.status==='pending').length} nominations to review</span></div>
      <section className="market-v2-panel market-v2-create-plan">
        <div><span className="market-v2-eyebrow">NEW CAMPAIGN</span><h3>Create a campaign</h3><p>Examples: Weekend Flash Deals, Back-to-School Shoes or January Clearance. New campaigns start as drafts.</p></div>
        <div className="market-v2-create-plan-fields">
          <label>Campaign name<input maxLength="100" value={newCampaign.name} onChange={e=>setNewCampaign(v=>({...v,name:e.target.value}))} placeholder="e.g. Weekend Flash Deals"/></label>
          <label>Short description<input maxLength="1000" value={newCampaign.description} onChange={e=>setNewCampaign(v=>({...v,description:e.target.value}))} placeholder="What is this campaign about?"/></label>
          <label>Starts<input type="datetime-local" value={newCampaign.starts_at} onChange={e=>setNewCampaign(v=>({...v,starts_at:e.target.value}))}/></label>
          <label>Ends<input type="datetime-local" value={newCampaign.ends_at} onChange={e=>setNewCampaign(v=>({...v,ends_at:e.target.value}))}/></label>
          <label>Minimum discount (%)<input type="number" min="1" max="90" value={newCampaign.minimum_discount_percent} onChange={e=>setNewCampaign(v=>({...v,minimum_discount_percent:e.target.value}))}/></label>
          <label>Maximum discount (%)<input type="number" min="1" max="90" value={newCampaign.maximum_discount_percent} onChange={e=>setNewCampaign(v=>({...v,maximum_discount_percent:e.target.value}))}/></label>
        </div>
        <div className="market-v2-plan-actions"><button className="market-v2-button primary" disabled={busy||newCampaign.name.trim().length<3||!newCampaign.starts_at||!newCampaign.ends_at} onClick={async()=>{const ok=await action({action:'create-campaign',...newCampaign,starts_at:new Date(newCampaign.starts_at).toISOString(),ends_at:new Date(newCampaign.ends_at).toISOString()},'Campaign created as a draft.');if(ok)setNewCampaign(v=>({...v,name:'',description:''}));}}>Create draft campaign</button></div>
      </section>
      <div className="market-v2-plan-grid">{(data?.campaigns||[]).map(c=><article className="market-v2-plan-card" key={c.id}>
        <div className="market-v2-plan-top"><span>CAMPAIGN #{c.id}</span><Status value={c.status}/></div><h3>{c.name}</h3><p>{c.description||'No campaign description.'}</p>
        <div className="market-v2-campaign-meta"><span>{dateTime(c.starts_at)} – {dateTime(c.ends_at)}</span><span>{c.minimum_discount_percent}%–{c.maximum_discount_percent}% discount</span><span>{c.nomination_count} nominations · {c.approved_count} approved · {c.pending_count} pending</span><span>Seller nominations {c.seller_nominations_open?'open':'closed'}</span></div>
        <div className="market-v2-plan-actions"><button className="market-v2-button primary" disabled={busy||c.status==='active'} onClick={()=>saveStatus(c,'active')}>Activate</button><button className="market-v2-button secondary" disabled={busy||c.status!=='active'} onClick={()=>saveStatus(c,'paused')}>Pause</button><button className="market-v2-button secondary" disabled={busy} onClick={()=>saveStatus(c,c.status,c.seller_nominations_open===false)}> {c.seller_nominations_open?'Close nominations':'Reopen nominations'}</button><button className="market-v2-button secondary" disabled={busy||c.status==='ended'} onClick={()=>saveStatus(c,'ended',false)}>End campaign</button></div>
      </article>)}</div>
      <section className="market-v2-panel market-v2-notifications"><div className="market-v2-panel-heading"><div><span className="market-v2-eyebrow">SELLER SUBMISSIONS</span><h3>Product nominations</h3></div><span className="market-v2-summary-chip">{(data?.campaignProducts||[]).filter(p=>p.status==='pending').length} pending</span></div>
        {(data?.campaignProducts||[]).map(p=><article className="market-v2-notification" key={p.id}><span className="market-v2-notification-icon"><Megaphone size={17}/></span><div className="market-v2-notification-copy"><div><strong>{p.product_name}</strong><span className="market-v2-summary-chip">{p.discount_percent}% off</span></div><p>{p.campaign_name} · Seller: {p.seller_name}</p><small>{dateTime(p.created_at)} · Campaign: {dateTime(p.starts_at)} – {dateTime(p.ends_at)}</small></div><div className="market-v2-actions">{p.status==='pending'?<><button className="market-v2-button success" disabled={busy} onClick={()=>action({action:'campaign-product-decision',campaign_product_id:p.id,status:'approved'},'Campaign product approved.')}>Approve</button><button className="market-v2-button danger" disabled={busy} onClick={()=>action({action:'campaign-product-decision',campaign_product_id:p.id,status:'rejected'},'Campaign product rejected.')}>Reject</button></>:<Status value={p.status}/>}</div></article>)}
        {!(data?.campaignProducts||[]).length&&<EmptyState title="No seller nominations yet" detail="Product nominations will appear here when sellers apply to your campaigns."/>}
      </section>
    </div>;
  };

  const renderPlans = () => {
    const dateInput = value => { if(!value)return ''; const d=new Date(value); return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16); };
    const planPayload = p => {
      const draft = offerDrafts[p.code] || {};
      return {action:'update-listing-plan',code:p.code,name:String(planNameDrafts[p.code] ?? p.name),fee_kes:Number(planDrafts[p.code] ?? p.fee_kes),product_limit:Number(planLimitDrafts[p.code] ?? p.product_limit ?? 1),duration_days:Number(planDurationDrafts[p.code] ?? p.duration_days ?? 1),active:p.active,offer_percent:Number(draft.percent ?? p.offer_percent ?? 0),offer_starts_at:(draft.start ?? dateInput(p.offer_starts_at))?new Date(draft.start ?? dateInput(p.offer_starts_at)).toISOString():null,offer_ends_at:(draft.end ?? dateInput(p.offer_ends_at))?new Date(draft.end ?? dateInput(p.offer_ends_at)).toISOString():null};
    };
    return <div className="market-v2-page">
      <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">SELLER MONETISATION</span><h2>Listing plans & offers</h2><p>Create new subscriptions, edit existing plans, control product allowances and schedule discounts.</p></div></div>
      <section className="market-v2-panel market-v2-create-plan">
        <div><span className="market-v2-eyebrow">NEW SUBSCRIPTION</span><h3>Create a plan</h3><p>New plans become available to approved sellers as soon as they are saved.</p></div>
        <div className="market-v2-create-plan-fields">
          <label>Plan name<input maxLength="80" value={newPlan.name} onChange={e=>setNewPlan(v=>({...v,name:e.target.value}))} placeholder="e.g. Starter Plus"/></label>
          <label>Price (KSh)<input type="number" min="0" max="10000000" step="1" value={newPlan.fee_kes} onChange={e=>setNewPlan(v=>({...v,fee_kes:e.target.value}))} placeholder="e.g. 1200"/></label>
          <label>Product allowance<input type="number" min="1" max="100000" step="1" value={newPlan.product_limit} onChange={e=>setNewPlan(v=>({...v,product_limit:e.target.value}))}/></label>
          <label>Duration (days)<input type="number" min="1" max="3650" step="1" value={newPlan.duration_days} onChange={e=>setNewPlan(v=>({...v,duration_days:e.target.value}))}/></label>
        </div>
        <div className="market-v2-plan-actions"><button className="market-v2-button primary" disabled={busy||!newPlan.name.trim()||newPlan.fee_kes===''||Number(newPlan.fee_kes)<0||Number(newPlan.product_limit)<1||Number(newPlan.duration_days)<1} onClick={async()=>{const saved=await action({action:'create-listing-plan',...newPlan},'New subscription plan created.');if(saved)setNewPlan({name:'',fee_kes:'',product_limit:'20',duration_days:'30'});}}>Create subscription plan</button></div>
      </section>
      <div className="market-v2-plan-grid">{(data?.plans || []).filter(p => p.billing_type==='subscription' || p.code==='per_product').map(p => {
        const draft=offerDrafts[p.code]||{},percent=Number(draft.percent ?? p.offer_percent ?? 0),start=draft.start ?? dateInput(p.offer_starts_at),end=draft.end ?? dateInput(p.offer_ends_at),effective=percent>0?Math.round(Number(planDrafts[p.code]??p.fee_kes)*(100-percent)/100):Number(planDrafts[p.code]??p.fee_kes);
        return <article className="market-v2-plan-card" key={p.code}>
          <div className="market-v2-plan-top"><span>{p.billing_type === 'subscription' ? 'SUBSCRIPTION' : 'PAY PER LISTING'}</span><Status value={p.active ? 'active' : 'inactive'} /></div>
          <h3>{p.name}</h3><p>{p.billing_type === 'subscription' ? (p.product_limit + ' product slots for ' + p.duration_days + ' days.') : 'One approved product listing credit.'}</p>
          <label>Plan name<input type="text" maxLength="80" value={planNameDrafts[p.code] ?? p.name} onChange={e=>setPlanNameDrafts(v=>({...v,[p.code]:e.target.value}))}/></label>
          {p.billing_type==='subscription' && <label>Subscription duration (days)<input type="number" min="1" max="3650" step="1" value={planDurationDrafts[p.code] ?? p.duration_days} onChange={e=>setPlanDurationDrafts(v=>({...v,[p.code]:e.target.value}))}/></label>}
          <label>Regular price in KSh<input type="number" min="0" max="10000000" value={planDrafts[p.code] ?? p.fee_kes} onChange={e => setPlanDrafts(v => ({ ...v, [p.code]: e.target.value }))} /></label>
          {p.billing_type==='subscription' && <label>Maximum products per subscription<input type="number" min="1" max="100000" step="1" value={planLimitDrafts[p.code] ?? p.product_limit} onChange={e=>setPlanLimitDrafts(v=>({...v,[p.code]:e.target.value}))}/></label>}
          {p.billing_type==='subscription' && <div className="market-v2-offer-editor">
            <strong>Limited-time offer</strong>
            <label>Discount percentage<input type="number" min="0" max="90" value={percent} onChange={e=>setOfferDrafts(v=>({...v,[p.code]:{...v[p.code],percent:e.target.value}}))}/></label>
            <label>Offer starts<input type="datetime-local" value={start} onChange={e=>setOfferDrafts(v=>({...v,[p.code]:{...v[p.code],start:e.target.value}}))}/></label>
            <label>Offer ends<input type="datetime-local" value={end} onChange={e=>setOfferDrafts(v=>({...v,[p.code]:{...v[p.code],end:e.target.value}}))}/></label>
            <small>{percent>0?<>Promotional price: <b>{money(effective)}</b> · {p.offer_active?'Offer currently live':'Offer scheduled or awaiting save'}</>:'No active discount configured.'}</small>
          </div>}
          <div className="market-v2-plan-actions"><button className="market-v2-button primary" disabled={busy} onClick={()=>action(planPayload(p),'Plan pricing and promotional offer saved.')}>Save plan & offer</button><button className="market-v2-button secondary" disabled={busy} onClick={()=>action({...planPayload(p),active:!p.active},p.active?'Listing plan archived. Existing subscriptions and payments remain intact.':'Listing plan re-enabled.')}>{p.active?'Archive plan':'Re-enable plan'}</button></div>
          <small className="market-v2-plan-code">Plan code: {p.code} · {p.billing_type==='subscription'?'Existing seller subscriptions keep their original expiry date.':'Billing type is protected.'}</small>
        </article>;
      })}</div>
      <div className="market-v2-info-banner"><AlertCircle size={18} /><p>Archiving hides a plan from new seller purchases but keeps its code, payment records and existing subscriptions intact. Editing a plan changes the terms used for new purchases; current subscriptions keep their recorded expiry. Product allowances limit each seller's live and pending listings. Inventory quantities are tracked separately for each size and colour where variants are enabled.</p></div>
    </div>;
  };

  const renderNotifications = () => <div className="market-v2-page">
    <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">ACTIVITY CENTRE</span><h2>Notifications</h2><p>Keep track of seller applications, listing payments and product submissions.</p></div><button className="market-v2-button secondary" disabled={busy || !Number(data?.adminNotificationCount)} onClick={() => action({ action: 'admin-notifications-read-all' }, 'All notifications marked as read.')}>Mark all as read</button></div>
    <div className="market-v2-panel market-v2-notifications">{notifications.map(n => <article className={'market-v2-notification ' + (!n.read_at ? 'unread' : '')} key={n.id}><span className="market-v2-notification-icon"><Bell size={17} /></span><div className="market-v2-notification-copy"><div><strong>{n.title}</strong>{!n.read_at && <span className="market-v2-new">NEW</span>}</div><p>{n.message}</p><small>{dateTime(n.created_at)}</small></div><div className="market-v2-actions"><button className="market-v2-button secondary" disabled={busy} onClick={() => action({ action: n.read_at ? 'admin-notification-unread' : 'admin-notification-read', notification_id: n.id }, n.read_at ? 'Notification marked unread.' : 'Notification marked as read.')}>{n.read_at ? 'Mark unread' : 'Mark read'}</button><button className="market-v2-button danger" disabled={busy} onClick={() => action({ action: 'admin-notification-clear', notification_id: n.id }, 'Notification cleared.')}>Clear</button></div></article>)}{!notifications.length && <EmptyState title="You are all caught up" detail="There are no marketplace notifications to show." />}</div>
  </div>;

  const renderReviews = () => <div className="market-v2-page">
    <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">CUSTOMER TRUST</span><h2>Customer reviews</h2><p>Only paid customers can submit reviews. Approve genuine feedback before it appears on product pages.</p></div><span className="market-v2-summary-chip">{(data?.reviews||[]).filter(r=>r.status==='pending').length} awaiting moderation</span></div>
    <div className="market-v2-panel market-v2-notifications">{(data?.reviews||[]).map(r=><article className="market-v2-notification" key={r.id}><span className="market-v2-notification-icon"><Star size={17}/></span><div className="market-v2-notification-copy"><div><strong>{r.product_name}</strong><span className="market-v2-summary-chip">{'★'.repeat(Number(r.rating))} · {r.rating}/5</span></div><p><b>{r.review_title||'Customer review'}</b> — {r.review_body}</p><small>{r.customer_name} · Order {r.order_number} · {dateTime(r.created_at)}</small>{r.moderation_note&&<small>Moderator note: {r.moderation_note}</small>}</div><div className="market-v2-actions">{r.status==='pending'?<><button className="market-v2-button success" disabled={busy} onClick={()=>action({action:'product-review-decision',review_id:r.id,status:'approved'},'Review approved and published.')}>Approve</button><button className="market-v2-button danger" disabled={busy} onClick={()=>action({action:'product-review-decision',review_id:r.id,status:'rejected'},'Review rejected.')}>Reject</button></>:<Status value={r.status}/>}</div></article>)}{!(data?.reviews||[]).length&&<EmptyState title="No customer reviews yet" detail="Reviews from verified purchases will appear here for moderation."/>}</div>
  </div>;

  const renderSupport = () => <div className="market-v2-page">
    <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">CUSTOMER CARE</span><h2>Escalated conversations</h2><p>Review customer issues raised with ShoeShop support, reply in the same thread and close resolved cases.</p></div><span className="market-v2-summary-chip">{(data?.escalatedConversations||[]).length} open cases</span></div>
    <div className="market-v2-panel market-v2-support-list">
      {(data?.escalatedConversations||[]).map(thread=><article className="market-v2-support-case" key={thread.id}>
        <div className="market-v2-support-head"><div><strong>Case #{thread.id} · {thread.product_name}</strong><small>{thread.customer_name||'Customer'}{thread.phone&&<> · <a href={'tel:'+thread.phone}>{thread.phone}</a></>} · Seller: {thread.seller_name} · {dateTime(thread.escalated_at)}</small></div><Status value={thread.status}/></div>
        <div className="market-v2-support-reason"><b>Customer's reason for escalation</b><p>{thread.escalation_reason||'No reason supplied.'}</p></div>
        <div className="market-v2-support-history">{(thread.messages||[]).map(message=><div className={'market-v2-support-message '+message.sender_role} key={message.id}><b>{message.sender_role==='admin'?'ShoeShop support':message.sender_role==='seller'?thread.seller_name:'Customer'}</b><p>{message.body}</p><small>{dateTime(message.created_at)}</small></div>)}</div>
        <div className="market-v2-support-actions"><textarea aria-label={'Reply to case '+thread.id} rows={3} maxLength={2000} value={supportDrafts[thread.id]||''} onChange={e=>setSupportDrafts(v=>({...v,[thread.id]:e.target.value}))} placeholder="Write a clear, helpful support reply…"/><div className="market-v2-actions"><button className="market-v2-button secondary" disabled={busy||!String(supportDrafts[thread.id]||'').trim()} onClick={async()=>{const message=String(supportDrafts[thread.id]||'').trim();const ok=await action({action:'support-reply',conversation_id:thread.id,message},'Support reply sent to the conversation.');if(ok)setSupportDrafts(v=>({...v,[thread.id]:''}))}}>Send reply</button><button className="market-v2-button success" disabled={busy} onClick={()=>action({action:'support-resolve',conversation_id:thread.id},'Support case resolved and conversation closed.')}>Resolve case</button></div></div>
      </article>)}
      {!(data?.escalatedConversations||[]).length&&<EmptyState title="No escalated cases" detail="When a customer escalates a seller conversation, it will appear here for ShoeShop support."/>}
    </div>
  </div>;

  const renderAudit = () => <div className="market-v2-page">
    <div className="market-v2-page-heading"><div><span className="market-v2-eyebrow">ACCOUNTABILITY</span><h2>Activity history</h2><p>A read-only record of sensitive marketplace decisions made by the administrator.</p></div><span className="market-v2-summary-chip">{(data?.auditLog || []).length} recent events</span></div>
    <div className="market-v2-panel market-v2-notifications">
      {(data?.auditLog || []).map(item => <article className="market-v2-notification" key={item.id}>
        <span className="market-v2-notification-icon"><Activity size={17}/></span>
        <div className="market-v2-notification-copy"><div><strong>{String(item.action || '').replaceAll('_',' ')}</strong><span className="market-v2-summary-chip">{item.entity_type} · {item.entity_label || ('#'+item.entity_id)}</span></div><p>{item.actor || 'Administrator'} recorded this decision.</p><small>{dateTime(item.created_at)}</small></div>
        <div className="market-v2-audit-details"><small>Record #{item.id}</small>{item.details && Object.keys(item.details).length>0 && <small>{Object.entries(item.details).map(([key,value])=>key.replaceAll('_',' ')+': '+String(value)).join(' · ')}</small>}</div>
      </article>)}
      {!(data?.auditLog || []).length && <EmptyState title="No decisions recorded yet" detail="Seller approvals, product reviews, listing payment verification and plan changes will appear here."/>}
    </div>
  </div>;

  const views = { overview: renderOverview, sellers: renderSellers, products: renderProducts, reviews: renderReviews, payments: renderPayments, fulfilment: renderFulfilment, plans: renderPlans, campaigns: renderCampaigns, notifications: renderNotifications, support: renderSupport, audit: renderAudit };

  if (embedded) return <section className="market-v2-embedded">
    <div className="market-v2-embedded-head">
      <div><span className="market-v2-eyebrow">SHOESHOP MARKETPLACE</span><h2>Marketplace operations</h2><p>Seller network, catalogue approvals, listing access and seller fulfilment.</p></div>
      <button className="market-v2-button secondary" onClick={() => load()} disabled={loading}><RefreshCw size={15}/> Refresh</button>
    </div>
    <nav className="market-v2-embedded-nav" aria-label="Marketplace sections">{nav.map(item => <button key={item.id} className={tab===item.id?'active':''} onClick={() => {setTab(item.id);setQuery('');setFilter('all')}}><item.icon size={16}/><span>{item.label}</span>{item.count>0&&<b>{item.count}</b>}</button>)}</nav>
    {error && <div className="market-v2-alert error"><AlertCircle size={17}/>{error}<button onClick={()=>setError('')} aria-label="Dismiss error"><X size={16}/></button></div>}
    {notice && <div className="market-v2-alert success"><CheckCircle2 size={17}/>{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss message"><X size={16}/></button></div>}
    {showSearch && <div className="market-v2-toolbar"><label className="market-v2-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={'Search '+currentTitle.toLowerCase()+'...'}/></label><label className="market-v2-filter"><span>STATUS</span><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option>{(tab==='sellers'?['pending','approved','rejected','suspended']:tab==='products'?['pending','approved','rejected','suspended']:tab==='payments'?['pending','paid','failed']:['pending','confirmed','processing','ready','completed','cancelled','paid']).map(v=><option key={v} value={v}>{statusText(v)}</option>)}</select><ChevronDown size={14}/></label><span className="market-v2-result-count">{filteredRows.length} records</span></div>}
    {loading ? <div className="market-v2-loading"><span/><strong>Preparing marketplace operations…</strong><small>Loading seller, listing and payment records.</small></div> : data ? views[tab]() : <EmptyState title="Marketplace data unavailable" detail="Refresh the workspace or try again in a moment."/>}
  </section>;

  return <main className="market-v2-shell">
    <aside className={'market-v2-sidebar ' + (mobileNav ? 'open' : '')}>
      <div className="market-v2-brand"><span className="market-v2-brand-mark"><Store size={21} /></span><div><strong>SHOESHOP</strong><small>MARKETPLACE ADMIN</small></div><button className="market-v2-mobile-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={19} /></button></div>
      <div className="market-v2-workspace-label">WORKSPACE</div>
      <nav>{nav.map(item => <button key={item.id} className={tab === item.id ? 'active' : ''} onClick={() => { setTab(item.id); setMobileNav(false); setQuery(''); setFilter('all'); }}><item.icon size={18} /><span>{item.label}</span>{item.count > 0 && <b>{item.count}</b>}</button>)}</nav>
      <div className="market-v2-sidebar-bottom"><a href="/admin"><ArrowLeft size={16} /> Main shop admin</a><button onClick={logout} disabled={busy}><LogOut size={16} /> Sign out</button><small>Marketplace operations · Kenya</small></div>
    </aside>
    {mobileNav && <button className="market-v2-backdrop" onClick={() => setMobileNav(false)} aria-label="Close menu" />}
    <section className="market-v2-main">
      <header className="market-v2-topbar"><div className="market-v2-topbar-left"><button className="market-v2-menu" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={19} /></button><div><span>SHOESHOP / MARKETPLACE</span><strong>{currentTitle}</strong></div></div><div className="market-v2-topbar-right"><span className="market-v2-live"><i /> Live workspace</span><button className="market-v2-icon-button" onClick={() => load()} aria-label="Refresh marketplace data" disabled={loading}><RefreshCw size={17} /></button><a href="/" target="_blank" rel="noreferrer">View storefront <ArrowRight size={14} /></a></div></header>
      <div className="market-v2-content">
        {error && <div className="market-v2-alert error"><AlertCircle size={17} />{error}<button onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button></div>}
        {notice && <div className="market-v2-alert success"><CheckCircle2 size={17} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message"><X size={16} /></button></div>}
        {showSearch && <div className="market-v2-toolbar"><label className="market-v2-search"><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder={'Search ' + currentTitle.toLowerCase() + '...'} /></label><label className="market-v2-filter"><span>STATUS</span><select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{(tab === 'sellers' ? ['pending', 'approved', 'rejected', 'suspended'] : tab === 'products' ? ['pending', 'approved', 'rejected', 'suspended'] : tab === 'payments' ? ['pending', 'paid', 'failed'] : ['pending', 'confirmed', 'processing', 'ready', 'completed', 'cancelled', 'paid']).map(v => <option key={v} value={v}>{statusText(v)}</option>)}</select><ChevronDown size={14} /></label><span className="market-v2-result-count">{filteredRows.length} records</span></div>}
        {loading ? <div className="market-v2-loading"><span /><strong>Preparing your marketplace workspace…</strong><small>Loading live seller, listing and payment records.</small></div> : data ? views[tab]() : <EmptyState title="Marketplace data unavailable" detail="Refresh the workspace or try again in a moment." />}
        <footer className="market-v2-footer"><span>© {new Date().getFullYear()} ShoeShop Marketplace</span><span>Seller-first commerce · Kenya</span></footer>
      </div>
    </section>
  </main>;
}

export default MarketplaceAdmin;
