import { useEffect, useState } from 'react';

export default function Settlement() {
  const [data, setData] = useState(null);
  const [from, setFrom] = useState(new Date().toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));

  const load = async () => {
    const p = new URLSearchParams({ from, to });
    const r = await fetch('/api/settlement?' + p.toString(), { credentials: 'include' });
    if (r.ok) setData(await r.json());
  };
  useEffect(() => { load(); }, []);

  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;

  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Van Settlement Management</h1>
      <p style={{ color: '#786a73' }}>Daily stock reconciliation, cash, credit, recovery and cash shortage.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} />
        <button onClick={load} style={{ height: 36, padding: '0 14px', borderRadius: 8, border: 0, background: 'linear-gradient(135deg,#a9364d,#762039)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Apply</button>
      </div>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>Date</th><th style={{ padding: 8 }}>Van</th><th style={{ padding: 8 }}>Salesman</th><th style={{ padding: 8, textAlign: 'right' }}>Net Sales</th><th style={{ padding: 8, textAlign: 'right' }}>Cash</th><th style={{ padding: 8, textAlign: 'right' }}>Credit</th><th style={{ padding: 8, textAlign: 'right' }}>Closing</th><th style={{ padding: 8 }}>Status</th></tr></thead>
          <tbody>
            {data.settlements.map((s) => (
              <tr key={s.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{s.date}</td>
                <td style={{ padding: 8 }}>{s.number}</td>
                <td style={{ padding: 8 }}>{s.salesman || '-'}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(s.sales_value).toLocaleString()}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(s.cash_sales).toLocaleString()}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(s.credit_sales).toLocaleString()}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(s.closing_balance).toLocaleString()}</td>
                <td style={{ padding: 8 }}>{s.status}</td>
              </tr>
            ))}
            {data.settlements.length === 0 && <tr><td colSpan="8" style={{ padding: 12, textAlign: 'center', color: '#786a73' }}>No settlements in this range.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}