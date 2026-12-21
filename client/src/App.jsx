import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Products from './pages/Products.jsx';
import Inventory from './pages/Inventory.jsx';
import Customers from './pages/Customers.jsx';
import Vans from './pages/Vans.jsx';
import Layout from './components/Layout.jsx';
import { AuthProvider, useAuth } from './auth.jsx';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{padding:40}}>Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<Protected><Layout><Dashboard /></Layout></Protected>} />
        <Route path="/products" element={<Protected><Layout><Products /></Layout></Protected>} />
        <Route path="/inventory" element={<Protected><Layout><Inventory /></Layout></Protected>} />
        <Route path="/customers" element={<Protected><Layout><Customers /></Layout></Protected>} />
        <Route path="/vans" element={<Protected><Layout><Vans /></Layout></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}