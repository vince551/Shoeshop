import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowLeft,ArrowUpRight,MessageCircle,Phone,Share2,Store,PackageOpen} from 'lucide-react';
import './styles.css';

const money=value=>'KSh '+Number(value||0).toLocaleString('en-KE');
const imageFor=product=>product.image_url||(product.category==='Formal'?'/images/bata.jpeg':'/images/raba.jpeg');
function SellerStorefront(){
  const slug=decodeURIComponent(window.location.pathname.split('/').filter(Boolean).pop()||'');
  const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useEffect(()=>{let alive=true;(async()=>{try{const response=await fetch('/api/storefront?slug='+encodeURIComponent(slug),{headers:{Accept:'application/json'}});const payload=await response.json();if(!response.ok)throw new Error(payload.error||'Unable to load this storefront.');if(alive)setData(payload)}catch(e){if(alive)setError(e.message)}finally{if(alive)setLoading(false)}})();return()=>{alive=false}},[slug]);
  const share=async()=>{const url=window.location.href;try{if(navigator.share)await navigator.share({title:data?.seller?.display_name+' · ShoeShop',text:'Shop this independent ShoeShop seller storefront.',url});else if(navigator.clipboard){await navigator.clipboard.writeText(url);alert('Storefront link copied.')}}catch{}};
  const phone=String(data?.seller?.phone||'').replace(/[^0-9+]/g,'');
  const whatsapp=phone?(phone.startsWith('+')?phone.slice(1):phone.startsWith('0')?'254'+phone.slice(1):phone):'';
  return <main className="public-seller-page">
    <header className="public-seller-nav"><a href="/" className="public-seller-brand"><Store size={20}/> ShoeShop</a><a href="/#shop" className="public-seller-back"><ArrowLeft size={15}/> Back to shopping</a></header>
    {loading?<div className="public-seller-state">Loading seller storefront…</div>:error?<section className="public-seller-state"><h1>Storefront unavailable</h1><p>{error}</p><a className="public-seller-button" href="/">Return to ShoeShop</a></section>:<>
      <section className="public-seller-hero"><div><span className="public-seller-kicker">SHOESHOP INDEPENDENT SELLER</span><h1>{data.seller.display_name}</h1><p>{data.seller.bio||'Explore footwear listed by this approved independent seller.'}</p><div className="public-seller-trust">Approved independent seller <span>·</span> Direct seller fulfilment</div></div><button className="public-seller-button" onClick={share}><Share2 size={16}/> Share shop</button></section>
      <section className="public-seller-catalogue"><div className="public-seller-heading"><div><span className="public-seller-kicker">SELLER COLLECTION</span><h2>Available footwear</h2><p>{data.products.length} approved {data.products.length===1?'listing':'listings'} from this seller.</p></div></div>
        {data.products.length?<div className="public-seller-grid">{data.products.map(product=>{const stock=product.variants?.length?product.variants.reduce((sum,v)=>sum+Number(v.stock_quantity||0),0):product.stock_quantity;const out=stock!==null&&stock!==undefined&&Number(stock)<=0;return <article className="public-seller-product" key={product.id}><a className="public-seller-product-image" href={'/?product='+encodeURIComponent(product.slug)}><img src={imageFor(product)} alt={product.name} loading="lazy"/></a><div className="public-seller-product-info"><span>{product.category||'Footwear'}</span><h3><a href={'/?product='+encodeURIComponent(product.slug)}>{product.name}</a></h3><strong>{money(product.price_kes)}</strong>{stock!==null&&stock!==undefined&&<small className={out?'out':''}>{out?'Currently out of stock':Number(stock)<=5?'Only '+stock+' pair(s) left':stock+' pairs available'}</small>}<a className="public-seller-product-link" href={'/?product='+encodeURIComponent(product.slug)}>View product <ArrowUpRight size={14}/></a></div></article>})}</div>:<div className="public-seller-empty"><PackageOpen size={28}/><h3>No active listings yet</h3><p>This seller has not published any products at the moment.</p></div>}
      </section>
      <footer className="public-seller-footer"><div><strong>{data.seller.display_name}</strong><p>Independent seller on ShoeShop. Product payments and fulfilment are arranged directly with the seller.</p></div><div className="public-seller-contact">{phone&&<a href={'tel:'+phone}><Phone size={15}/> Call seller</a>}{whatsapp&&<a href={'https://wa.me/'+whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={15}/> WhatsApp seller</a>}</div></footer>
    </>}
  </main>;
}
createRoot(document.getElementById('root')).render(<SellerStorefront/>);
