import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const loc = useLocation();
  const links = [
    { to: '/', label: 'Dashboard' },
    { to: '/products', label: 'Products' },
  ];
  return (
    <div style={{ display: 'flex', minHeight: '100vh', fontFamily: '"DM Sans",sans-serif' }}>
      <aside style={{ width: 220, background: '#421421', color: '#fff', padding: 16 }}>
        <div style={{ fontFamily: '"Playfair Display",serif', fontSize: 18, fontWeight: 700, marginBottom: 16 }}>Bilal Trader</div>
        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {links.map((l) => (
            <Link key={l.to} to={l.to} style={{ color: loc.pathname === l.to ? '#fff' : '#e7cbd3', textDecoration: 'none', padding: '8px 10px', borderRadius: 8, background: loc.pathname === l.to ? 'rgba(255,255,255,.12)' : 'transparent' }}>{l.label}</Link>
          ))}
        </nav>
        <div style={{ marginTop: 'auto', paddingTop: 24, fontSize: 12, color: '#c99eaa' }}>
          {user?.name}<br />{user?.role}
          <button onClick={logout} style={{ marginTop: 8, width: '100%', padding: 6, borderRadius: 6, border: '1px solid #6a3a4a', background: 'transparent', color: '#fff', cursor: 'pointer' }}>Sign out</button>
        </div>
      </aside>
      <main style={{ flex: 1, background: '#fff9f6', overflow: 'auto' }}>{children}</main>
    </div>
  );
}