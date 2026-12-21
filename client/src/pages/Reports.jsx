import { useEffect, useState } from 'react';

const TYPES = [
  ['summary', 'Daily Sales Summary'],
  ['product', 'Product-Wise Sales'],
  ['salesman', 'Salesman-Wise Sales & Recovery'],
  ['customer', 'Customer Credit & Recovery'],
  ['stock', 'Stock Issuance & Return'],
  ['shortage', 'Cash Shortage Report'],
  ['expense', 'Expense & Profit'],
];

export default function Reports() {
  const [type, setType] = useState('summary');
  const [from, setFrom] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState(null);

  const load = async () => {
    const p = new URLSearchParams({ type, from, to });
    const r = await fetch('/api/reports?' + p.toString(), { credentials: 'include' });
    if (r.ok) setData(await r.json());
  };
  useEffect(() => { load(); }, []);

  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Reports & Analytics</h1>
      <p style={{ color: '#786a73' }}>Sales, recovery, stock, expenses and profit reports.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <select value={type} onChange={(e) => setType(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8 }}>
          {TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} />
        <button onClick={load} style={{ height: 36, padding: '0 14px', borderRadius: 8, border: 0, background: 'linear-gradient(135deg,#a9364d,#762039)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Apply</button>
      </div>
      {data && (
        <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
          <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
            <thead style={{ background: '#f3dadd' }}>
              <tr>{(data.head || []).map((h, i) => <th key={i} style={{ padding: 8, textAlign: 'left' }}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {(data.raw || []).map((r, i) => (
                <tr key={i} style={{ borderTop: '1px solid #efdee1' }}>
                  {Object.values(r).map((v, j) => <td key={j} style={{ padding: 8 }}>{String(v)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}