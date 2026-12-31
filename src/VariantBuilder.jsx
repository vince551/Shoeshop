import React, { useState } from 'react';

const DEFAULT_SWATCHES = { black: '#171717', white: '#f5f5f5', brown: '#795548', red: '#d32f2f', blue: '#1565c0', grey: '#808080', gray: '#808080', cream: '#f3e5c8', tan: '#c49a6c', green: '#2e7d32', navy: '#172554' };

export default function VariantBuilder({ value = [], onChange, compact = false }) {
  const [color, setColor] = useState('');
  const [hex, setHex] = useState('#171717');
  const [sizes, setSizes] = useState('');
  const [stock, setStock] = useState('0');
  const [error, setError] = useState('');
  const [addedCount, setAddedCount] = useState(0);

  const addSizes = event => {
    event.preventDefault();
    event.stopPropagation();
    const name = color.trim();
    const parsed = sizes.split(/[,,\s]+/).map(x => x.trim()).filter(Boolean);
    const unique = [...new Set(parsed)];
    if (!name || !unique.length) { setError('Enter a colour and at least one size.'); return; }
    if (!/^#[0-9a-f]{6}$/i.test(hex)) { setError('Choose a valid colour swatch.'); return; }
    if (!/^\d+$/.test(stock) || !Number.isSafeInteger(Number(stock))) { setError('Enter a whole-number stock quantity of zero or more.'); return; }
    const additions = unique.map(size => ({ size, color: name, color_hex: hex, stock_quantity: Number(stock) }));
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
  const remove = index => onChange(value.filter((_, i) => i !== index));

  return <section className="seller-stat" style={{ marginTop: 12 }}>
    <strong>Sizes, colours & stock</strong>
    <p className="seller-muted">Choose a colour, enter its shoe sizes separated by commas, and set the starting stock per size. Tapping the button below adds a separate stock row for every size. You can then edit each row or add another colour.</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 64px', gap: 8, alignItems: 'end' }}>
      <label className="seller-label">Colour name<input className="seller-input" value={color} placeholder="e.g. Black" onChange={e => { const next=e.target.value; setColor(next); const found=DEFAULT_SWATCHES[next.trim().toLowerCase()]; if(found)setHex(found); }}/></label>
      <label className="seller-label">Swatch<input className="seller-input" aria-label="Colour swatch" type="color" value={hex} onChange={e => setHex(e.target.value)} style={{ padding: 4, height: 42 }}/></label>
    </div>
    <label className="seller-label">Available shoe sizes<input className="seller-input" value={sizes} placeholder="2, 3, 4, 5, 6, 7, 8" onChange={e => {setSizes(e.target.value);setAddedCount(0);}}/></label>
    <label className="seller-label">Starting stock for each size<input className="seller-input" type="number" min="0" step="1" value={stock} onChange={e => setStock(e.target.value)}/><small className="seller-muted">This quantity is copied to each size. You can change each size's stock separately below.</small></label>
    <button type="button" className="variant-add-button" onClick={addSizes} aria-label="Add one stock option for every entered size and this colour"><span aria-hidden="true">＋</span> Add these sizes <small>for {color.trim() || 'this colour'}</small></button>
    {error && <p role="alert" className="seller-alert">{error}</p>}
    {addedCount > 0 && <p className="variant-add-success" role="status">{addedCount} size option{addedCount===1?'':'s'} added. Adjust stock below if needed.</p>}
    {value.length > 0 && <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
      {value.map((variant, index) => <div key={index} style={{ display: 'grid', gridTemplateColumns: '12px minmax(0,1fr) 82px 54px', gap: 8, alignItems: 'center' }}>
        <span aria-label={variant.color} title={variant.color} style={{ width: 12, height: 12, borderRadius: 99, background: variant.color_hex, border: '1px solid #999' }}/>
        <span>{variant.color} · Size {variant.size}</span>
        <input className="seller-input" aria-label={'Stock for '+variant.color+' size '+variant.size} type="number" min="0" step="1" value={variant.stock_quantity} onChange={e => updateStock(index, e.target.value)} style={{ margin: 0 }}/>
        <button type="button" className="seller-btn light" aria-label={'Remove '+variant.color+' size '+variant.size} onClick={() => remove(index)}>×</button>
      </div>)}
      <small className="seller-muted">{value.length} size/colour options · {value.reduce((sum,v)=>sum+Math.max(0,Number(v.stock_quantity)||0),0)} units total</small>
    </div>}
  </section>;
}
