import React, { useEffect, useState } from 'react';

const DEFAULT_SWATCHES = { black: '#171717', white: '#f5f5f5', brown: '#795548', red: '#d32f2f', blue: '#1565c0', grey: '#808080', gray: '#808080', cream: '#f3e5c8', tan: '#c49a6c', green: '#2e7d32', navy: '#172554' };

export default function VariantBuilder({ value = [], onChange, compact = false, defaultPrice = 0 }) {
  const [color, setColor] = useState('');
  const [hex, setHex] = useState('#171717');
  const [sizes, setSizes] = useState('');
  const [stock, setStock] = useState('0');
  const [price, setPrice] = useState(String(defaultPrice || ''));
  const [error, setError] = useState('');
  const [addedCount, setAddedCount] = useState(0);
  useEffect(() => { if (!price && Number(defaultPrice) > 0) setPrice(String(defaultPrice)); }, [defaultPrice, price]);

  const addSizes = event => {
    event.preventDefault();
    event.stopPropagation();
    const name = color.trim();
    const parsed = sizes.split(/[,,\s]+/).map(x => x.trim()).filter(Boolean);
    const unique = [...new Set(parsed)];
    if (!name || !unique.length) { setError('Enter a colour and at least one size.'); return; }
    if (!/^#[0-9a-f]{6}$/i.test(hex)) { setError('Choose a valid colour swatch.'); return; }
    if (!/^\d+$/.test(stock) || !Number.isSafeInteger(Number(stock))) { setError('Enter a whole-number stock quantity of zero or more.'); return; }
    if (!/^\d+$/.test(price) || !Number.isSafeInteger(Number(price)) || Number(price) < 1) { setError('Enter a valid selling price in whole KSh.'); return; }
    const additions = unique.map(size => ({ size, color: name, color_hex: hex, stock_quantity: Number(stock), price_kes: Number(price) }));
    const existing = new Set(value.map(v => String(v.size).toLowerCase() + '|' + String(v.color).toLowerCase()));
    if (additions.some(v => existing.has(v.size.toLowerCase() + '|' + v.color.toLowerCase()))) {
      setError('Some size/colour combinations already exist. Add only the missing sizes.'); return;
    }
    if (value.length + additions.length > 100) { setError('A product can have up to 100 size/colour options.'); return; }
    onChange([...value, ...additions]);
    setAddedCount(additions.length);
    setSizes('');
    setError('');
  };

  const updateStock = (index, next) => onChange(value.map((v, i) => i === index ? { ...v, stock_quantity: next } : v));
  const updatePrice = (index, next) => onChange(value.map((v, i) => i === index ? { ...v, price_kes: next } : v));
  const remove = index => onChange(value.filter((_, i) => i !== index));

  return <section className="seller-stat" style={{ marginTop: 12 }}>
    <strong>Sizes, colours & stock</strong>
    <p className="seller-muted">Choose a colour, enter its sizes, then set the starting stock and selling price. Each size gets its own editable price and stock row.</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 64px', gap: 8, alignItems: 'end' }}>
      <label className="seller-label">Colour name<input className="seller-input" value={color} placeholder="e.g. Black" onChange={e => { const next=e.target.value; setColor(next); const found=DEFAULT_SWATCHES[next.trim().toLowerCase()]; if(found)setHex(found); }}/></label>
      <label className="seller-label">Swatch<input className="seller-input" aria-label="Colour swatch" type="color" value={hex} onChange={e => setHex(e.target.value)} style={{ padding: 4, height: 42 }}/></label>
    </div>
    <label className="seller-label">Available shoe sizes<input className="seller-input" value={sizes} placeholder="2, 3, 4, 5, 6, 7, 8" onChange={e => {setSizes(e.target.value);setAddedCount(0);}}/></label>
    <label className="seller-label">Selling price for each size (KSh)<input className="seller-input" type="number" min="1" step="1" value={price} onChange={e => setPrice(e.target.value)}/><small className="seller-muted">This price is copied to each size. You can change each size's price below.</small></label>
    <label className="seller-label">Starting stock for each size<input className="seller-input" type="number" min="0" step="1" value={stock} onChange={e => setStock(e.target.value)}/><small className="seller-muted">This quantity is copied to each size. You can change each size's stock separately below.</small></label>
    <button type="button" className="variant-add-button" onClick={addSizes} aria-label="Add one stock option for every entered size and this colour"><span aria-hidden="true">＋</span> Add these sizes <small>for {color.trim() || 'this colour'}</small></button>
    {error && <p role="alert" className="seller-alert">{error}</p>}
    {addedCount > 0 && <p className="variant-add-success" role="status">{addedCount} size option{addedCount===1?'':'s'} added. Adjust stock below if needed.</p>}
    {value.length > 0 && <div className="variant-options-list">
      <div className="variant-options-heading"><strong>Added size options</strong><span>{value.length} option{value.length===1?'':'s'}</span></div>
      {value.map((variant, index) => <article className="variant-option-card" key={index}>
        <div className="variant-option-top">
          <div className="variant-option-name"><span aria-label={variant.color} title={variant.color} style={{ background: variant.color_hex }}/> <strong>{variant.color}</strong><span>Size {variant.size}</span></div>
          <button type="button" className="variant-remove-button" aria-label={'Remove '+variant.color+' size '+variant.size} onClick={() => remove(index)}>Remove <span aria-hidden="true">×</span></button>
        </div>
        <div className="variant-option-fields">
          <label className="seller-label">Selling price <small>(KSh)</small><input className="seller-input" aria-label={'Price in KSh for '+variant.color+' size '+variant.size} type="number" min="1" step="1" value={variant.price_kes ?? defaultPrice} onChange={e => updatePrice(index, e.target.value)} /></label>
          <label className="seller-label">Stock quantity <small>(units)</small><input className="seller-input" aria-label={'Stock for '+variant.color+' size '+variant.size} type="number" min="0" step="1" value={variant.stock_quantity} onChange={e => updateStock(index, e.target.value)} /></label>
        </div>
      </article>)}
      <div className="variant-options-summary"><span>Price and stock are managed independently for every size.</span><strong>{value.reduce((sum,v)=>sum+Math.max(0,Number(v.stock_quantity)||0),0)} units in stock</strong></div>
    </div>}
  </section>;
}
