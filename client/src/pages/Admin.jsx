import { useEffect, useState } from 'react';

export default function Admin() {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch('/api/admin', { credentials: 'include' }).then((r) => r.json()).then(setData).catch(() => {});
  }, []);
  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;
  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Admin & User Management</h1>
      <p style={{ color: '#786a73' }}>Users, roles, approvals, activity logs and backups.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12, marginBottom: 16 }}>
        <Stat title="Users" value={data.users.length} />
        <Stat title="Pending approvals" value={data.drafts.length} />
        <Stat title="Counter invoices" value={data.counts.sales} />
        <Stat title="Activity records" value={data.counts.logs} />
      </div>
      <h3 style={{ color: '#641e30' }}>Users</h3>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>Name</th><th style={{ padding: 8 }}>Username</th><th style={{ padding: 8 }}>Role</th><th style={{ padding: 8 }}>Status</th></tr></thead>
          <tbody>
            {data.users.map((u) => (
              <tr key={u.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8 }}>{u.name}</td>
                <td style={{ padding: 8, fontFamily: 'monospace' }}>{u.username}</td>
                <td style={{ padding: 8 }}>{u.role}</td>
                <td style={{ padding: 8 }}>{u.active ? 'Active' : 'Disabled'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 style={{ color: '#641e30' }}>Activity log</h3>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>Time</th><th style={{ padding: 8 }}>User</th><th style={{ padding: 8 }}>Action</th><th style={{ padding: 8 }}>Detail</th></tr></thead>
          <tbody>
            {data.logs.map((l) => (
              <tr key={l.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 8, fontSize: 11 }}>{l.created_at}</td>
                <td style={{ padding: 8 }}>{l.username}</td>
                <td style={{ padding: 8 }}>{l.action}</td>
                <td style={{ padding: 8, fontSize: 11 }}>{l.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ title, value }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, padding: 16 }}>
      <div style={{ fontSize: 12, color: '#786a73', fontWeight: 600 }}>{title}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: '#641e30', marginTop: 4 }}>{value}</div>
    </div>
  );
}