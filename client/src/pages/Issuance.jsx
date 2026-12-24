import { useEffect, useState } from 'react';

export default function Issuance() {
  const [data, setData] = useState(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [van, setVan] = useState('');

  const load = async () => {
    const p = new URLSearchParams({ date, ...(van ? { van } : {}) });
    const r = await fetch('/api/issuance?' + p.toString(), { credentials: 'include' });
    if (r.ok) { const d = await r.json(); setData(d); if (!van && d.selectedVan) setVan(d.selectedVan); }
  };
  useEffect(() => { load(); }, []);

  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;

  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Morning Stock Issuance</h1>
      <p style={{ color: '#786a73' }}>Load vans with stock and generate the issuance slip.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <select value={van} onChange={(e) => { setVan(e.target.value); }} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8 }}>
          {data.vans.map((v) => <option key={v.id} value={v.id}>{v.number}</option>)}
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} />
        <button onClick={load} style={{ height: 36, padding: '0 14px', borderRadius: 8, border: 0, background: 'linear-gradient(135deg,#a9364d,#762039)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Load</button>
      </div>
      {data.asg && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', marginBottom: 16, background: '#faf5f6', border: '1px solid #efdee1', borderRadius: 10, fontSize: 13 }}>
          <span>Salesman: <b>{data.asg.salesman_name || '-'}</b> · Route: <b>{data.asg.route_name || '-'}</b></span>
          <span>Pending Closing Balance: <b style={{ color: Number(data.pendingClosingBalance) > 0 ? '#b91c1c' : 'inherit' }}>Rs {Number(data.pendingClosingBalance || 0).toLocaleString()}</b></span>
        </div>
      )}
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>SKU</th><th style={{ padding: 8 }}>Product</th><th style={{ padding: 8, textAlign: 'right' }}>Warehouse</th></tr></thead>
          <tbody>
            {data.products.map((p) => (
              <tr key={p.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8, fontFamily: 'monospace' }}>{p.sku}</td>
                <td style={{ padding: 8 }}>{p.name}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{p.wh}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 style={{ color: '#641e30' }}>Issuances for {date}</h3>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>Van</th><th style={{ padding: 8 }}>Salesman</th><th style={{ padding: 8, textAlign: 'right' }}>Lines</th><th style={{ padding: 8, textAlign: 'right' }}>Value</th><th style={{ padding: 8 }}>Status</th></tr></thead>
          <tbody>
            {data.list.map((i) => (
              <tr key={i.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{i.number}</td>
                <td style={{ padding: 8 }}>{i.salesman || '-'}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{i.lines}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(i.total_value).toLocaleString()}</td>
                <td style={{ padding: 8 }}>{i.settled ? 'Settled' : 'Pending'}</td>
              </tr>
            ))}
            {data.list.length === 0 && <tr><td colSpan="5" style={{ padding: 12, textAlign: 'center', color: '#786a73' }}>No issuance for this date.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}