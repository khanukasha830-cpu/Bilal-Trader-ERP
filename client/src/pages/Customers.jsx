import { useEffect, useState } from 'react';

export default function Customers() {
  const [customers, setCustomers] = useState([]);

  const load = async () => {
    const r = await fetch('/api/customers', { credentials: 'include' });
    if (r.ok) { const d = await r.json(); setCustomers(d.customers || []); }
  };
  useEffect(() => { load(); }, []);

  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Customers</h1>
      <p style={{ color: '#786a73' }}>Customer list with outstanding balance.</p>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}>
            <tr>
              <th style={{ padding: 8, textAlign: 'left' }}>Code</th>
              <th style={{ padding: 8, textAlign: 'left' }}>Name</th>
              <th style={{ padding: 8, textAlign: 'left' }}>Shop</th>
              <th style={{ padding: 8, textAlign: 'left' }}>Phone</th>
              <th style={{ padding: 8, textAlign: 'right' }}>Credit Limit</th>
              <th style={{ padding: 8, textAlign: 'right' }}>Balance</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{c.code}</td>
                <td style={{ padding: 8 }}>{c.name}</td>
                <td style={{ padding: 8 }}>{c.shop_name}</td>
                <td style={{ padding: 8 }}>{c.phone}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(c.credit_limit).toLocaleString()}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(c.balance).toLocaleString()}</td>
              </tr>
            ))}
            {customers.length === 0 && <tr><td colSpan="6" style={{ padding: 12, textAlign: 'center', color: '#786a73' }}>No customers.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}