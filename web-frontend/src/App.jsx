import Analytics from './pages/Analytics';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import UserDetail from './pages/UserDetail';
import Verifications from './pages/Verifications';
import FemaleVerification from './pages/FemaleVerification';
import Withdrawals from './pages/Withdrawals';
import Calls from './pages/Calls';
import Feedback from './pages/Feedback';
import Notifications from './pages/Notifications';
import Transactions from './pages/Transactions';
import Settings from './pages/Settings';
import Reports from './pages/Reports';
import Advertisements from './pages/Advertisements';
import GiftManagement from './pages/GiftManagement';

// Guards the authenticated layout routes. If no token, bounce to /login.
function ProtectedRoute() {
  const token = localStorage.getItem('admin_token');
  if (!token) return <Navigate to="/login" replace />;
  return <Layout />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="users" element={<Users />} />
          <Route path="users/:id" element={<UserDetail />} />
          <Route path="verifications" element={<Verifications />} />
          <Route path="female-verification" element={<FemaleVerification />} />
          <Route path="withdrawals" element={<Withdrawals />} />
          <Route path="calls" element={<Calls />} />
          <Route path="feedback" element={<Feedback />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="settings" element={<Settings />} />
          <Route path="reports" element={<Reports />} />
          <Route path="advertisements" element={<Advertisements />} />
          <Route path="gifts" element={<GiftManagement />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
