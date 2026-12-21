import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

export default function Search() {
  const [params] = useSearchParams();
  const q = params.get('q') || '';
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!q) { setData(null); return; }
    fetch('/api/search?q=' + encodeURIComponent(q), { credentials: 'include' }).then((r) => r.json()).then(setData).catch(() => {});
  }, [q]);
  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Search</h1>
      <p style={{ color: '#786a73' }}>{q ? `Results for "${q}"` : 'Use the search box.'}</p>
      {data && (
        <div>
          {data.products?.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <h3 style={{ color: '#641e30' }}>Products ({data.products.length})</h3>
              {data.products.map((p) => <div key={p.id} style={{ padding: 8, background: '#fff', border: '1px solid #efdee1', borderRadius: 8, marginBottom: 4 }}>{p.name} <span style={{ color: '#786a73', fontSize: 12 }}>{p.sku}</span></div>)}
            </div>
          )}
          {data.customers?.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <h3 style={{ color: '#641e30' }}>Customers ({data.customers.length})</h3>
              {data.customers.map((c) => <div key={c.id} style={{ padding: 8, background: '#fff', border: '1px solid #efdee1', borderRadius: 8, marginBottom: 4 }}>{c.name} <span style={{ color: '#786a73', fontSize: 12 }}>{c.code}</span></div>)}
            </div>
          )}
          {data.vans?.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <h3 style={{ color: '#641e30' }}>Vans ({data.vans.length})</h3>
              {data.vans.map((v) => <div key={v.id} style={{ padding: 8, background: '#fff', border: '1px solid #efdee1', borderRadius: 8, marginBottom: 4 }}>{v.number} <span style={{ color: '#786a73', fontSize: 12 }}>{v.model}</span></div>)}
            </div>
          )}
          {data.salesmen?.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <h3 style={{ color: '#641e30' }}>Salesmen ({data.salesmen.length})</h3>
              {data.salesmen.map((s) => <div key={s.id} style={{ padding: 8, background: '#fff', border: '1px solid #efdee1', borderRadius: 8, marginBottom: 4 }}>{s.name}</div>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}