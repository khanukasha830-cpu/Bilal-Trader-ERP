import { useEffect, useState } from 'react';

export default function Pos() {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch('/api/pos', { credentials: 'include' }).then((r) => r.json()).then(setData).catch(() => {});
  }, []);
  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;
  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Counter Sales / POS</h1>
      <p style={{ color: '#786a73' }}>Cash and credit invoices with automatic stock and ledger update.</p>
      <h3 style={{ color: '#641e30' }}>Recent invoices</h3>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>#</th><th style={{ padding: 8 }}>Customer</th><th style={{ padding: 8, textAlign: 'right' }}>Total</th><th style={{ padding: 8 }}>Date</th></tr></thead>
          <tbody>
            {data.recent.map((s) => (
              <tr key={s.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{s.id}</td>
                <td style={{ padding: 8 }}>{s.customer || 'Walk-in'}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(s.total).toLocaleString()}</td>
                <td style={{ padding: 8 }}>{s.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ color: '#786a73', fontSize: 12, marginTop: 12 }}>Products: {data.products.length} · Customers: {data.customers.length} · Vans: {data.vans.length}</p>
    </div>
  );
}