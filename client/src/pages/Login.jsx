import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const ok = await login(username, password);
    setLoading(false);
    if (ok) navigate('/');
    else setError('Wrong username or password.');
  };

  return (
    <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',background:'#fff9f6',fontFamily:'"DM Sans",sans-serif'}}>
      <div style={{width:'min(100%,420px)',background:'#fff',border:'1px solid #efdee1',borderRadius:18,padding:40,boxShadow:'0 24px 60px rgba(17,24,39,.10)'}}>
        <h1 style={{fontFamily:'"Playfair Display",serif',fontSize:32,color:'#641e30',margin:'0 0 8px'}}>Sign in</h1>
        <p style={{color:'#786a73',margin:'0 0 24px'}}>Enter your company credentials to continue.</p>
        <form onSubmit={submit}>
          <label style={{display:'block',marginBottom:16}}>
            <span style={{fontSize:14,fontWeight:600,display:'block',marginBottom:6}}>Username</span>
            <input value={username} onChange={(e)=>setUsername(e.target.value)} required style={{width:'100%',height:48,border:'1px solid #efdee1',borderRadius:10,padding:'0 14px',fontSize:15}} />
          </label>
          <label style={{display:'block',marginBottom:16}}>
            <span style={{fontSize:14,fontWeight:600,display:'block',marginBottom:6}}>Password</span>
            <input type="password" value={password} onChange={(e)=>setPassword(e.target.value)} required style={{width:'100%',height:48,border:'1px solid #efdee1',borderRadius:10,padding:'0 14px',fontSize:15}} />
          </label>
          {error && <div style={{color:'#9d1824',background:'#fdecee',border:'1px solid #f6c9ce',borderRadius:8,padding:'10px 12px',marginBottom:16,fontSize:13}}>{error}</div>}
          <button type="submit" disabled={loading} style={{width:'100%',height:52,background:'linear-gradient(135deg,#a9364d,#762039)',color:'#fff',fontWeight:700,fontSize:16,border:0,borderRadius:16,cursor:'pointer'}}>{loading?'Signing in...':'Sign in'}</button>
        </form>
      </div>
    </div>
  );
}