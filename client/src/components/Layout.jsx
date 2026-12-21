import { Link, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../auth.jsx';

const links = [
  { to: '/', label: 'Dashboard' },
  { to: '/products', label: 'Products' },
  { to: '/inventory', label: 'Inventory' },
  { to: '/customers', label: 'Customers' },
  { to: '/vans', label: 'Vans' },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const loc = useLocation();
  const [open, setOpen] = useState(false);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', fontFamily: '"DM Sans",sans-serif' }}>
      {/* mobile top bar */}
      <div className="m-topbar" style={{ display: 'none', position: 'fixed', top: 0, left: 0, right: 0, height: 56, background: '#421421', color: '#fff', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px', zIndex: 101 }}>
        <button onClick={() => setOpen(!open)} style={{ background: 'transparent', border: 0, color: '#fff', fontSize: 24, cursor: 'pointer' }}>☰</button>
        <span style={{ fontWeight: 700 }}>Bilal Trader</span>
        <span />
      </div>

      {open && <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 99 }} />}

      <aside style={{
        width: 220, background: '#421421', color: '#fff', padding: 16,
        position: 'fixed', top: 0, bottom: 0, left: open ? 0 : undefined,
        transform: window.innerWidth <= 900 ? (open ? 'translateX(0)' : 'translateX(-100%)') : 'none',
        transition: 'transform .25s', zIndex: 100,
      }}>
        <div style={{ fontFamily: '"Playfair Display",serif', fontSize: 18, fontWeight: 700, marginBottom: 16 }}>Bilal Trader</div>
        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {links.map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} style={{ color: loc.pathname === l.to ? '#fff' : '#e7cbd3', textDecoration: 'none', padding: '8px 10px', borderRadius: 8, background: loc.pathname === l.to ? 'rgba(255,255,255,.12)' : 'transparent' }}>{l.label}</Link>
          ))}
        </nav>
        <div style={{ position: 'absolute', bottom: 16, left: 16, right: 16, fontSize: 12, color: '#c99eaa' }}>
          {user?.name}<br />{user?.role}
          <button onClick={logout} style={{ marginTop: 8, width: '100%', padding: 6, borderRadius: 6, border: '1px solid #6a3a4a', background: 'transparent', color: '#fff', cursor: 'pointer' }}>Sign out</button>
        </div>
      </aside>

      <main style={{ flex: 1, background: '#fff9f6', marginLeft: window.innerWidth > 900 ? 220 : 0, padding: 0, minHeight: '100vh' }}>
        <div style={{ padding: 0 }}>{children}</div>
      </main>

      <style>{`
        @media (max-width:900px){
          .m-topbar{display:flex !important;}
          main{margin-left:0 !important; padding-top:56px !important;}
        }
      `}</style>
    </div>
  );
}