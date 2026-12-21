import { useEffect, useState } from 'react';

export default function Vans() {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch('/api/vans', { credentials: 'include' }).then((r) => r.json()).then(setData).catch(() => {});
  }, []);
  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;
  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Van & Salesman Management</h1>
      <p style={{ color: '#786a73' }}>Fleet, salesmen, route assignment, rotation and van ledgers.</p>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}>
            <tr>
              <th style={{ padding: 8, textAlign: 'left' }}>Van</th>
              <th style={{ padding: 8, textAlign: 'left' }}>Salesman</th>
              <th style={{ padding: 8, textAlign: 'left' }}>Route</th>
              <th style={{ padding: 8, textAlign: 'right' }}>Stock Value</th>
              <th style={{ padding: 8, textAlign: 'right' }}>Outstanding</th>
              <th style={{ padding: 8, textAlign: 'left' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {data.vans.map((v) => (
              <tr key={v.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}><b>{v.number}</b><div style={{ fontSize: 11, color: '#786a73' }}>{v.model}</div></td>
                <td style={{ padding: 8 }}>{v.salesman}</td>
                <td style={{ padding: 8 }}>{v.route}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(v.stock).toLocaleString()}</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{Number(v.outstanding).toLocaleString()}</td>
                <td style={{ padding: 8 }}>{v.active ? 'Active' : 'Inactive'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 style={{ color: '#641e30' }}>Salesmen</h3>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8, textAlign: 'left' }}>Name</th><th style={{ padding: 8, textAlign: 'right' }}>Outstanding</th><th style={{ padding: 8, textAlign: 'left' }}>Status</th></tr></thead>
          <tbody>
            {data.salesmen.map((s) => (
              <tr key={s.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{s.name}<div style={{ fontSize: 11, color: '#786a73' }}>{s.phone}</div></td>
                <td style={{ padding: 8, textAlign: 'right' }}>-</td>
                <td style={{ padding: 8 }}>{s.active ? 'Active' : 'Inactive'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}