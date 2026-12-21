import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Products from './pages/Products.jsx';
import Inventory from './pages/Inventory.jsx';
import Customers from './pages/Customers.jsx';
import Vans from './pages/Vans.jsx';
import Issuance from './pages/Issuance.jsx';
import Pos from './pages/Pos.jsx';
import SpotSales from './pages/SpotSales.jsx';
import Settlement from './pages/Settlement.jsx';
import Recovery from './pages/Recovery.jsx';
import Accounts from './pages/Accounts.jsx';
import Reports from './pages/Reports.jsx';
import Admin from './pages/Admin.jsx';
import Search from './pages/Search.jsx';
import Alerts from './pages/Alerts.jsx';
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
        <Route path="/issuance" element={<Protected><Layout><Issuance /></Layout></Protected>} />
        <Route path="/pos" element={<Protected><Layout><Pos /></Layout></Protected>} />
        <Route path="/spot-sales" element={<Protected><Layout><SpotSales /></Layout></Protected>} />
        <Route path="/settlement" element={<Protected><Layout><Settlement /></Layout></Protected>} />
        <Route path="/recovery" element={<Protected><Layout><Recovery /></Layout></Protected>} />
        <Route path="/accounts" element={<Protected><Layout><Accounts /></Layout></Protected>} />
        <Route path="/reports" element={<Protected><Layout><Reports /></Layout></Protected>} />
        <Route path="/admin" element={<Protected><Layout><Admin /></Layout></Protected>} />
        <Route path="/search" element={<Protected><Layout><Search /></Layout></Protected>} />
        <Route path="/alerts" element={<Protected><Layout><Alerts /></Layout></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}