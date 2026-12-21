import { useEffect, useState } from 'react';

export default function SpotSales() {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch('/api/spot-sales', { credentials: 'include' }).then((r) => r.json()).then(setData).catch(() => {});
  }, []);
  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;
  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Spot Sales</h1>
      <p style={{ color: '#786a73' }}>Van spot sales (posted settlements).</p>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>Date</th><th style={{ padding: 8 }}>Van</th><th style={{ padding: 8 }}>Salesman</th><th style={{ padding: 8, textAlign: 'right' }}>Sales</th></tr></thead>
          <tbody>
            {data.settlements.map((s) => (
              <tr key={s.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{s.date}</td>
                <td style={{ padding: 8 }}>{s.number}</td>
                <td style={{ padding: 8 }}>{s.salesman || '-'}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(s.sales_value).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}