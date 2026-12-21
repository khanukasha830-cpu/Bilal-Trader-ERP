import { Link, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../auth.jsx';

const links = [
  { to: '/', label: 'Dashboard' },
  { to: '/products', label: 'Products' },
  { to: '/inventory', label: 'Inventory' },
  { to: '/customers', label: 'Customers' },
  { to: '/vans', label: 'Vans' },
  { to: '/issuance', label: 'Issuance' },
  { to: '/pos', label: 'POS' },
  { to: '/spot-sales', label: 'Spot Sales' },
  { to: '/settlement', label: 'Settlement' },
  { to: '/recovery', label: 'Recovery' },
  { to: '/accounts', label: 'Accounts' },
  { to: '/reports', label: 'Reports' },
  { to: '/admin', label: 'Admin' },
  { to: '/search', label: 'Search' },
  { to: '/alerts', label: 'Alerts' },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const loc = useLocation();
  const [open, setOpen] = useState(false);

  return (
    <div className="app-shell">
      <div className="m-topbar">
        <button className="burger-btn" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
        <span className="brand-text">Bilal Trader</span>
        <span />
      </div>

      {open && <div className="backdrop" onClick={() => setOpen(false)} />}

      <aside className={'sidebar ' + (open ? 'open' : '')}>
        <div className="brand-text big">Bilal Trader</div>
        <nav className="nav">
          {links.map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className={'navlink ' + (loc.pathname === l.to ? 'active' : '')}>{l.label}</Link>
          ))}
        </nav>
        <div className="sidefoot">
          {user?.name}<br />{user?.role}
          <button onClick={logout} className="signout-btn">Sign out</button>
        </div>
      </aside>

      <main className="main-content">{children}</main>

      <style>{`
        .app-shell{display:flex;min-height:100vh;font-family:"DM Sans",sans-serif;}
        .m-topbar{display:none;}
        .sidebar{width:220px;background:#421421;color:#fff;padding:16px;position:fixed;top:0;bottom:0;left:0;overflow-y:auto;z-index:100;}
        .brand-text.big{font-family:"Playfair Display",serif;font-size:18px;font-weight:700;margin-bottom:16px;color:#fff;}
        .nav{display:flex;flex-direction:column;gap:4px;}
        .navlink{color:#e7cbd3;text-decoration:none;padding:8px 10px;border-radius:8px;}
        .navlink.active{color:#fff;background:rgba(255,255,255,.12);}
        .navlink:hover{color:#fff;}
        .sidefoot{position:absolute;bottom:16px;left:16px;right:16px;font-size:12px;color:#c99eaa;}
        .signout-btn{margin-top:8px;width:100%;padding:6px;border-radius:6px;border:1px solid #6a3a4a;background:transparent;color:#fff;cursor:pointer;}
        .main-content{flex:1;background:#fff9f6;margin-left:220px;min-height:100vh;}
        .backdrop{display:none;}
        @media (max-width:900px){
          .m-topbar{display:flex;position:fixed;top:0;left:0;right:0;height:56px;background:#421421;color:#fff;align-items:center;justify-content:space-between;padding:0 12px;z-index:101;}
          .burger-btn{background:transparent;border:0;color:#fff;font-size:24px;cursor:pointer;}
          .brand-text{font-weight:700;color:#fff;}
          .sidebar{transform:translateX(-100%);transition:transform .25s;}
          .sidebar.open{transform:translateX(0);}
          .main-content{margin-left:0;padding-top:56px;}
          .backdrop{display:block;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:99;}
        }
      `}</style>
    </div>
  );
}