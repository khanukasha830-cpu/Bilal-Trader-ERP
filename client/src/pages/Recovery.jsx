import { useEffect, useState } from 'react';

export default function Recovery() {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch('/api/recovery', { credentials: 'include' }).then((r) => r.json()).then(setData).catch(() => {});
  }, []);
  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;
  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Credit & Recovery Management</h1>
      <p style={{ color: '#786a73' }}>Customer-wise credit sales, recovery, receipts and aging.</p>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>Customer</th><th style={{ padding: 8, textAlign: 'right' }}>Outstanding</th><th style={{ padding: 8, textAlign: 'right' }}>0-30</th><th style={{ padding: 8, textAlign: 'right' }}>31-60</th><th style={{ padding: 8, textAlign: 'right' }}>61-90</th><th style={{ padding: 8, textAlign: 'right' }}>180+</th></tr></thead>
          <tbody>
            {data.rows.map((r, i) => (
              <tr key={i} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{r.name}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(r.balance).toLocaleString()}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{r.ag.current}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{r.ag.d30 + r.ag.d60}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{r.ag.d90}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{r.ag.old}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ color: '#786a73', fontSize: 12 }}>Total receivable: {Number(data.total).toLocaleString()}</p>
      <h3 style={{ color: '#641e30' }}>Recent receipts</h3>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>#</th><th style={{ padding: 8 }}>Customer</th><th style={{ padding: 8, textAlign: 'right' }}>Amount</th></tr></thead>
          <tbody>
            {data.receipts.map((r) => (
              <tr key={r.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>R-{r.id}</td>
                <td style={{ padding: 8 }}>{r.name}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(r.amount).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}