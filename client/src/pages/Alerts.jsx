import { useEffect, useState } from 'react';

export default function Alerts() {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch('/api/alerts', { credentials: 'include' }).then((r) => r.json()).then(setData).catch(() => {});
  }, []);
  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;
  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Alerts & Pending Tasks</h1>
      <h3 style={{ color: '#641e30' }}>Draft settlements ({data.drafts.length})</h3>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>Date</th><th style={{ padding: 8 }}>Van</th><th style={{ padding: 8 }}>Salesman</th><th style={{ padding: 8, textAlign: 'right' }}>Closing</th></tr></thead>
          <tbody>
            {data.drafts.map((s) => (
              <tr key={s.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{s.date}</td><td style={{ padding: 8 }}>{s.number}</td><td style={{ padding: 8 }}>{s.salesman || '-'}</td><td style={{ padding: 8, textAlign: 'right' }}>{Number(s.closing_balance).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 style={{ color: '#641e30' }}>Unissued vans ({data.unissued.length})</h3>
      <ul style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, padding: 16, listStyle: 'none', margin: '0 0 16px' }}>
        {data.unissued.map((v) => <li key={v.id} style={{ padding: 4 }}>{v.number} {v.model}</li>)}
      </ul>
      <h3 style={{ color: '#641e30' }}>Low stock ({data.lowStock.length})</h3>
      <ul style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, padding: 16, listStyle: 'none', margin: '0 0 16px' }}>
        {data.lowStock.map((p) => <li key={p.id} style={{ padding: 4 }}>{p.name} ({p.sku}) — {p.qty}</li>)}
      </ul>
      <h3 style={{ color: '#641e30' }}>Over credit limit ({data.overLimit.length})</h3>
      <ul style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, padding: 16, listStyle: 'none', margin: 0 }}>
        {data.overLimit.map((c) => <li key={c.id} style={{ padding: 4 }}>{c.name} ({c.code}) — {Number(c.bal).toLocaleString()} / {Number(c.credit_limit).toLocaleString()}</li>)}
      </ul>
    </div>
  );
}