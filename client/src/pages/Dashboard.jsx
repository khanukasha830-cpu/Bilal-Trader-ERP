import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = async (f, t) => {
    const p = new URLSearchParams();
    if (f) p.set('from', f);
    if (t) p.set('to', t);
    const r = await fetch('/api/dashboard?' + p.toString(), { credentials: 'include' });
    if (r.ok) {
      const d = await r.json();
      setData(d);
      setFrom(d.from); setTo(d.to);
    }
  };

  useEffect(() => { load(); }, []);

  if (!data) return <div style={{ padding: 24 }}>Loading...</div>;

  const maxTotal = Math.max(1, ...data.dayTotals.map((d) => d.total));

  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Distribution overview</h1>
      <p style={{ color: '#786a73' }}>Sales from {from} to {to}</p>

      <form onSubmit={(e) => { e.preventDefault(); load(from, to); }} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '12px 0', flexWrap: 'wrap' }}>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} />
        <span>to</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} />
        <button type="submit" style={{ height: 36, padding: '0 14px', borderRadius: 8, border: 0, background: 'linear-gradient(135deg,#a9364d,#762039)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Apply</button>
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginBottom: 16 }}>
        <Stat title="Sales in period" value={'Rs ' + Number(data.counter.v + data.spot.v).toLocaleString()} sub={'Counter Rs ' + Number(data.counter.v).toLocaleString() + ' · Spot Rs ' + Number(data.spot.v).toLocaleString()} />
        <Stat title="Cash in hand" value={'Rs ' + Number(data.cash.v).toLocaleString()} sub="Cash account balance" green />
        <Stat title="Market outstanding" value={'Rs ' + Number(data.ar.v).toLocaleString()} sub="Customer receivables" />
        <Stat title="Van stock value" value={'Rs ' + Number(data.stockVal.v).toLocaleString()} sub="Loaded with salesmen" />
      </div>

      <div style={{ marginBottom: 16 }}>
        <Card title="Overdue bills (due date passed, not received)" sub={data.overdue && data.overdue.count ? data.overdue.count + ' bill(s) · Rs ' + Number(data.overdue.total).toLocaleString() + ' pending · due after 7 days' : 'No bill is past its due date'}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
              <thead><tr style={{ background: '#f3dadd' }}><th style={{ padding: 6, textAlign: 'left' }}>Bill date</th><th style={{ padding: 6, textAlign: 'left' }}>Due date</th><th style={{ padding: 6, textAlign: 'left' }}>Status</th><th style={{ padding: 6, textAlign: 'left' }}>Customer</th><th style={{ padding: 6, textAlign: 'left' }}>Bill</th><th style={{ padding: 6, textAlign: 'right' }}>Outstanding</th></tr></thead>
              <tbody>
                {(data.overdue?.rows || []).map((b, i) => (
                  <tr key={i} style={{ borderTop: '1px solid #efdee1' }}>
                    <td style={{ padding: 6 }}>{b.date}</td>
                    <td style={{ padding: 6 }}>{b.dueDate}</td>
                    <td style={{ padding: 6 }}><span style={{ background: '#fdecee', color: '#9d1824', borderRadius: 999, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>Not received · {b.daysLate} day(s) late</span></td>
                    <td style={{ padding: 6 }}>{b.name}</td>
                    <td style={{ padding: 6 }}>{b.label}</td>
                    <td style={{ padding: 6, textAlign: 'right', color: '#a52c43', fontWeight: 600 }}>{Number(b.amount).toLocaleString()}</td>
                  </tr>
                ))}
                {(!data.overdue || data.overdue.rows.length === 0) && <tr><td colSpan="6" style={{ padding: 12, textAlign: 'center', color: '#786a73' }}>No bill is past its due date.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 12 }}>
        <Card title="Sales overview" sub="Counter and spot sales combined">
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 160, padding: '8px 0' }}>
            {data.dayTotals.map((d) => (
              <div key={d.date} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <div style={{ fontSize: 10, color: '#786a73' }}>{d.total ? (d.total / 1000).toFixed(0) + 'k' : ''}</div>
                <div style={{ width: '100%', background: '#a52c43', height: Math.max(2, (d.total / maxTotal) * 120) + 'px', borderRadius: 4 }}></div>
                <div style={{ fontSize: 9, color: '#786a73', whiteSpace: 'nowrap' }}>{new Date(d.date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Van operations" sub="">
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 40, fontWeight: 700, color: '#641e30' }}>{data.totalVans}</div>
            <div style={{ color: '#786a73' }}>Vans</div>
            <div style={{ marginTop: 8, fontSize: 13 }}>
              <div>Issued: {data.toVans.length}</div>
              <div>Not issued: {data.unissued}</div>
              <div>Pending settlements: {data.drafts}</div>
            </div>
          </div>
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 12, marginTop: 12 }}>
        <Card title="Recent van settlements" sub={data.recent.length + ' in range'}>
          <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#f3dadd' }}><th style={{ padding: 6, textAlign: 'left' }}>Date</th><th style={{ padding: 6, textAlign: 'left' }}>Van</th><th style={{ padding: 6, textAlign: 'right' }}>Sales</th><th style={{ padding: 6, textAlign: 'right' }}>Closing</th></tr></thead>
            <tbody>
              {data.recent.map((s) => (
                <tr key={s.id} style={{ borderTop: '1px solid #efdee1' }}>
                  <td style={{ padding: 6 }}>{s.date}</td>
                  <td style={{ padding: 6 }}>{s.number}</td>
                  <td style={{ padding: 6, textAlign: 'right' }}>{Number(s.sales_value).toLocaleString()}</td>
                  <td style={{ padding: 6, textAlign: 'right' }}>{Number(s.closing_balance).toLocaleString()}</td>
                </tr>
              ))}
              {data.recent.length === 0 && <tr><td colSpan="4" style={{ padding: 12, textAlign: 'center', color: '#786a73' }}>No data.</td></tr>}
            </tbody>
          </table>
        </Card>

        <Card title="Warehouse stock (low)" sub="">
          <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#f3dadd' }}><th style={{ padding: 6, textAlign: 'left' }}>Product</th><th style={{ padding: 6, textAlign: 'right' }}>Stock</th></tr></thead>
            <tbody>
              {data.lowStock.map((p, i) => (
                <tr key={i} style={{ borderTop: '1px solid #efdee1' }}>
                  <td style={{ padding: 6 }}>{p.name}<div style={{ fontSize: 11, color: '#786a73' }}>{p.sku}</div></td>
                  <td style={{ padding: 6, textAlign: 'right' }}>{p.qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 12, marginTop: 12 }}>
        <Card title="Top outstanding parties" sub="">
          <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
            <tbody>
              {data.topCustomers.map((c, i) => (
                <tr key={i} style={{ borderTop: '1px solid #efdee1' }}>
                  <td style={{ padding: 6 }}>{c.name}</td>
                  <td style={{ padding: 6, textAlign: 'right' }}>{Number(c.bal).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Monthly profit (last 12 months)" sub="Sales minus cost">
          <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#f3dadd' }}><th style={{ padding: 6, textAlign: 'left' }}>Month</th><th style={{ padding: 6, textAlign: 'right' }}>Sales</th><th style={{ padding: 6, textAlign: 'right' }}>Profit</th></tr></thead>
            <tbody>
              {data.monthlyRows.map((r, i) => (
                <tr key={i} style={{ borderTop: '1px solid #efdee1' }}>
                  <td style={{ padding: 6 }}>{r.m}</td>
                  <td style={{ padding: 6, textAlign: 'right' }}>{Number(r.sales).toLocaleString()}</td>
                  <td style={{ padding: 6, textAlign: 'right', color: r.profit >= 0 ? '#2d7a3e' : '#9d1824' }}>{Number(r.profit).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}

function Stat({ title, value, sub, green }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, padding: 16 }}>
      <div style={{ fontSize: 12, color: '#786a73', fontWeight: 600 }}>{title}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color: green ? '#2d7a3e' : '#641e30', marginTop: 4 }}>{value}</div>
      <div style={{ fontSize: 11, color: '#786a73', marginTop: 2 }}>{sub}</div>
    </div>
  );
}

function Card({ title, sub, children }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, padding: 16 }}>
      <div style={{ marginBottom: 8 }}>
        <div style={{ fontWeight: 700, color: '#641e30' }}>{title}</div>
        {sub && <div style={{ fontSize: 12, color: '#786a73' }}>{sub}</div>}
      </div>
      {children}
    </div>
  );
}