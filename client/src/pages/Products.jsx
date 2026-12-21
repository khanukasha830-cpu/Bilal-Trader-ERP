import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';

const empty = { sku: '', name: '', category: '', unit: 'Bottle', pack_size: 24, purchase_rate: '', sale_rate: '', carton_rate: 0, id: null };

export default function Products() {
  const { user } = useAuth();
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState(null); // null = hidden, object = editing/adding
  const [msg, setMsg] = useState('');

  const load = async () => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (cat) params.set('cat', cat);
    if (status) params.set('status', status);
    const r = await fetch('/api/products?' + params.toString(), { credentials: 'include' });
    if (r.ok) {
      const d = await r.json();
      setProducts(d.products || []);
      setCats(d.cats || []);
      setTotal(d.total || 0);
    }
  };

  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    const r = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(form),
    });
    const d = await r.json();
    if (r.ok) { setMsg('Saved.'); setForm(null); load(); }
    else setMsg(d.error || 'Error');
  };

  const toggle = async (id) => {
    await fetch('/api/products/' + id + '/toggle', { method: 'POST', credentials: 'include' });
    load();
  };

  const canWrite = ['admin', 'manager'].includes(user?.role);

  return (
    <div style={{ padding: 24, fontFamily: '"DM Sans",sans-serif' }}>
      <h1 style={{ fontFamily: '"Playfair Display",serif', color: '#641e30' }}>Products & Rates</h1>
      <p style={{ color: '#786a73' }}>Manage products, packaging, prices and stock.</p>
      {msg && <div style={{ background: '#fdecee', color: '#9d1824', padding: 10, borderRadius: 8, marginBottom: 12 }}>{msg}</div>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <input placeholder="Search products or SKU" value={q} onChange={(e) => setQ(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 10px' }} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8 }}>
          <option value="">All Categories</option>
          {cats.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ height: 36, border: '1px solid #efdee1', borderRadius: 8 }}>
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <button onClick={load} style={{ height: 36, padding: '0 14px', borderRadius: 8, border: '1px solid #efdee1', background: '#fff', cursor: 'pointer' }}>Search</button>
        {canWrite && <button onClick={() => setForm({ ...empty })} style={{ height: 36, padding: '0 14px', borderRadius: 8, border: 0, background: 'linear-gradient(135deg,#a9364d,#762039)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>+ Add product</button>}
      </div>

      {form && (
        <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, padding: 16, marginBottom: 16 }}>
          <h3 style={{ marginTop: 0, color: '#641e30' }}>{form.id ? 'Edit Product' : 'Add New Product'}</h3>
          <form onSubmit={submit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
            <label>SKU<input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} style={{ width: '100%', height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} /></label>
            <label>Name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ width: '100%', height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} /></label>
            <label>Category<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} style={{ width: '100%', height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} /></label>
            <label>Unit<select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} style={{ width: '100%', height: 36, border: '1px solid #efdee1', borderRadius: 8 }}>
              <option value="Bottle">Bottle</option><option value="Pack">Pack</option><option value="Carton">Pet</option>
            </select></label>
            <label>Pack size<input type="number" min="1" required value={form.pack_size} onChange={(e) => setForm({ ...form, pack_size: Number(e.target.value) })} style={{ width: '100%', height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} /></label>
            <label>Purchase rate<input type="number" step="0.01" required value={form.purchase_rate} onChange={(e) => setForm({ ...form, purchase_rate: Number(e.target.value) })} style={{ width: '100%', height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} /></label>
            <label>Selling rate<input type="number" step="0.01" required value={form.sale_rate} onChange={(e) => setForm({ ...form, sale_rate: Number(e.target.value) })} style={{ width: '100%', height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} /></label>
            <label>Pet rate<input type="number" step="0.01" value={form.carton_rate} onChange={(e) => setForm({ ...form, carton_rate: Number(e.target.value) })} style={{ width: '100%', height: 36, border: '1px solid #efdee1', borderRadius: 8, padding: '0 8px' }} /></label>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
              <button type="submit" style={{ height: 36, padding: '0 16px', borderRadius: 8, border: 0, background: 'linear-gradient(135deg,#a9364d,#762039)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{form.id ? 'Update' : 'Save'}</button>
              <button type="button" onClick={() => setForm(null)} style={{ height: 36, padding: '0 16px', borderRadius: 8, border: '1px solid #efdee1', background: '#fff', cursor: 'pointer' }}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div style={{ background: '#fff', border: '1px solid #efdee1', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: '#f3dadd' }}>
            <tr>
              <th style={{ textAlign: 'left', padding: 10 }}>Product / SKU</th>
              <th style={{ textAlign: 'left', padding: 10 }}>Pack</th>
              <th style={{ textAlign: 'right', padding: 10 }}>Purchase</th>
              <th style={{ textAlign: 'right', padding: 10 }}>Selling</th>
              <th style={{ textAlign: 'right', padding: 10 }}>Warehouse</th>
              <th style={{ textAlign: 'right', padding: 10 }}>Van</th>
              <th style={{ textAlign: 'left', padding: 10 }}>Status</th>
              <th style={{ padding: 10 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.length === 0 && <tr><td colSpan="8" style={{ padding: 20, textAlign: 'center', color: '#786a73' }}>No products.</td></tr>}
            {products.map((p) => (
              <tr key={p.id} style={{ borderTop: '1px solid #efdee1' }}>
                <td style={{ padding: 10 }}><b>{p.name}</b><div style={{ fontSize: 12, color: '#786a73' }}>{p.sku}</div></td>
                <td style={{ padding: 10 }}>{p.unit === 'Carton' ? '1 Pet' : p.pack_size + ' pcs'}</td>
                <td style={{ padding: 10, textAlign: 'right' }}>{p.purchase_rate}</td>
                <td style={{ padding: 10, textAlign: 'right' }}>{p.sale_rate}</td>
                <td style={{ padding: 10, textAlign: 'right' }}>{p.wh}</td>
                <td style={{ padding: 10, textAlign: 'right' }}>{p.van_qty}</td>
                <td style={{ padding: 10 }}>{p.active ? 'Active' : 'Inactive'}</td>
                <td style={{ padding: 10, whiteSpace: 'nowrap' }}>
                  {canWrite && <>
                    <button onClick={() => setForm({ ...p })} style={{ marginRight: 4, padding: '4px 8px', borderRadius: 6, border: '1px solid #efdee1', background: '#fff', cursor: 'pointer' }}>Edit</button>
                    <button onClick={() => toggle(p.id)} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #efdee1', background: '#fff', cursor: 'pointer' }}>{p.active ? 'Disable' : 'Enable'}</button>
                  </>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ color: '#786a73', fontSize: 12, marginTop: 8 }}>Showing {products.length} of {total}</p>
    </div>
  );
}