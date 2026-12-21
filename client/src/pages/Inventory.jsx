import { useEffect, useState } from 'react';

export default function Inventory() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [ss, setSs] = useState('');

  const load = async () => {
    const r = await fetch('/api/inventory', { credentials: 'include' });
    if (r.ok) setData(await r.json());
  };
  useEffect(() => { load(); }, []);

  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;

  const status = (wh) => {
    const w = Number(wh);
    if (w <= 0) return ['Out of stock', '#9d1824'];
    if (w < 100) return ['Low stock', '#b45309'];
    return ['In stock', '#2d7a3e'];
  };

  let rows = data.stockRows;
  if (q) rows = rows.filter((s) => `${s.sku} ${s.name}`.toLowerCase().includes(q.toLowerCase()));
  if (ss === 'in') rows = rows.filter((s) => status(s.wh_qty)[0] === 'In stock');
  if (ss === 'low') rows = rows.filter((s) => status(s.wh_qty)[0] === 'Low stock');
  if (ss === 'out') rows = rows.filter((s) => status(s.wh_qty)[0] === 'Out of stock');

  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Inventory</h1>
      <p style={{ color: '#786a73' }}>Stock position, movements, purchases, adjustments.</p>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <input placeholder="Search product, SKU..." value={q} onChange={(e) => setQ(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 10px' }} />
        <select value={ss} onChange={(e) => setSs(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8 }}>
          <option value="">Stock status: All</option>
          <option value="in">In stock</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </select>
      </div>

      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}>
            <tr>
              <th style={{ padding: 8, textAlign: 'left' }}>SKU</th>
              <th style={{ padding: 8, textAlign: 'left' }}>Product</th>
              <th style={{ padding: 8, textAlign: 'right' }}>Warehouse</th>
              <th style={{ padding: 8, textAlign: 'right' }}>Van</th>
              <th style={{ padding: 8, textAlign: 'right' }}>Cost Rate</th>
              <th style={{ padding: 8, textAlign: 'right' }}>Value</th>
              <th style={{ padding: 8, textAlign: 'left' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => {
              const [label, color] = status(s.wh_qty);
              return (
                <tr key={i} style={{ borderTop: '1px solid #efdee1' }}>
                  <td style={{ padding: 8, fontFamily: 'monospace' }}>{s.sku}</td>
                  <td style={{ padding: 8 }}>{s.name}</td>
                  <td style={{ padding: 8, textAlign: 'right' }}>{Number(s.wh_qty).toLocaleString()}</td>
                  <td style={{ padding: 8, textAlign: 'right' }}>{Number(s.van_qty).toLocaleString()}</td>
                  <td style={{ padding: 8, textAlign: 'right' }}>{s.purchase_rate}</td>
                  <td style={{ padding: 8, textAlign: 'right' }}>{(Number(s.wh_qty) + Number(s.van_qty)) * Number(s.purchase_rate)}</td>
                  <td style={{ padding: 8, color, fontWeight: 600 }}>{label}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h3 style={{ color: '#641e30' }}>Recent stock movements</h3>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>Date</th><th style={{ padding: 8 }}>Product</th><th style={{ padding: 8 }}>Type</th><th style={{ padding: 8, textAlign: 'right' }}>Qty</th></tr></thead>
          <tbody>
            {data.moves.map((m, i) => (
              <tr key={i} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{m.date}</td>
                <td style={{ padding: 8 }}>{m.name}</td>
                <td style={{ padding: 8 }}>{m.type}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{m.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 style={{ color: '#641e30' }}>Recent purchases</h3>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>Date</th><th style={{ padding: 8 }}>Supplier</th><th style={{ padding: 8, textAlign: 'right' }}>Total</th><th style={{ padding: 8, textAlign: 'right' }}>Lines</th></tr></thead>
          <tbody>
            {data.purchases.map((p, i) => (
              <tr key={i} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{p.date}</td>
                <td style={{ padding: 8 }}>{p.supplier || '-'}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(p.total).toLocaleString()}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{p.lines}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}