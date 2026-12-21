import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [me, setMe] = useState(null);

  useEffect(() => {
    fetch('/api/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => setMe(d))
      .catch(() => {});
  }, []);

  return (
    <div style={{padding:24,fontFamily:'"DM Sans",sans-serif'}}>
      <h1 style={{fontFamily:'"Playfair Display",serif',color:'#641e30'}}>Distribution overview</h1>
      <p style={{color:'#786a73'}}>Welcome, {user?.name} ({user?.role})</p>
      <pre style={{background:'#fff',padding:16,borderRadius:12,border:'1px solid #efdee1',marginTop:16}}>{JSON.stringify(me, null, 2)}</pre>
      <button onClick={logout} style={{marginTop:16,padding:'8px 16px',borderRadius:8,border:'1px solid #efdee1',background:'#fff',cursor:'pointer'}}>Sign out</button>
    </div>
  );
}