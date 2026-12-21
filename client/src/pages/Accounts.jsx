import { useEffect, useState } from 'react';

export default function Accounts() {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch('/api/accounts', { credentials: 'include' }).then((r) => r.json()).then(setData).catch(() => {});
  }, []);
  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;
  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Accounts & Vouchers</h1>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12, marginBottom: 16 }}>
        <Stat title="Cash" value={data.cashBal} />
        <Stat title="Bank" value={data.bankBal} />
        <Stat title="Income" value={data.income} />
        <Stat title="Expense" value={data.expense} />
        <Stat title="Profit" value={data.profit} />
      </div>
      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f3dadd' }}><tr><th style={{ padding: 8 }}>Code</th><th style={{ padding: 8 }}>Account</th><th style={{ padding: 8 }}>Type</th><th style={{ padding: 8, textAlign: 'right' }}>Debit</th><th style={{ padding: 8, textAlign: 'right' }}>Credit</th><th style={{ padding: 8, textAlign: 'right' }}>Balance</th></tr></thead>
          <tbody>
            {data.balances.map((b, i) => {
              const bal = ['asset', 'expense'].includes(b.type) ? Number(b.debit) - Number(b.credit) : Number(b.credit) - Number(b.debit);
              return (
                <tr key={i} style={{ borderTop: '1px solid #efdee1' }}>
                  <td style={{ padding: 8, fontFamily: 'monospace' }}>{b.code}</td>
                  <td style={{ padding: 8 }}>{b.name}</td>
                  <td style={{ padding: 8 }}>{b.type}</td>
                  <td style={{ padding: 8, textAlign: 'right' }}>{Number(b.debit).toLocaleString()}</td>
                  <td style={{ padding: 8, textAlign: 'right' }}>{Number(b.credit).toLocaleString()}</td>
                  <td style={{ padding: 8, textAlign: 'right' }}>{bal.toLocaleString()}</td>
                </tr>
              );
            })}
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
      <div style={{ fontSize: 20, fontWeight: 700, color: '#641e30', marginTop: 4 }}>{Number(value).toLocaleString()}</div>
    </div>
  );
}