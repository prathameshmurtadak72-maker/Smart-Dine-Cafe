import { Routes, Route, Navigate } from 'react-router-dom';
import AuthPage from './modules/authentication/AuthPage.jsx';
import OwnerDashboard from './modules/owner-admin/OwnerDashboard.jsx';
import CustomerMenu from './modules/customer-menu/CustomerMenu.jsx';
import KitchenDisplay from './modules/kitchen/KitchenDisplay.jsx';
import StaffManagement from './modules/owner-admin/StaffManagement.jsx';
import StaffPortal from './modules/owner-admin/StaffPortal.jsx';
import ChangePassword from './modules/authentication/ChangePassword.jsx';

function tokenRole() {
  try {
    const token = sessionStorage.getItem('token');
    if (!token) return null;
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(Array.from(atob(payload), c =>
      '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''))).role || null;
  } catch {
    return null;
  }
}

function ProtectedRoute({ roles, children }) {
  const role = tokenRole();
  if (!role) return <Navigate to="/login" replace />;
  if (!roles.includes(role)) {
    return <Navigate to={role === 'KITCHEN' ? '/kitchen' : '/owner'} replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage key="login" />} />
      <Route path="/register" element={<AuthPage key="register" register />} />
      <Route path="/owner" element={
        <ProtectedRoute roles={['RESTAURANT_OWNER']}>
          <OwnerDashboard />
        </ProtectedRoute>
      } />
      <Route path="/staff" element={
        <ProtectedRoute roles={['RESTAURANT_OWNER']}>
          <StaffManagement />
        </ProtectedRoute>
      } />
      <Route path="/staff-portal" element={
        <ProtectedRoute roles={['MANAGER', 'WAITER', 'CASHIER']}>
          <StaffPortal />
        </ProtectedRoute>
      } />
      <Route path="/change-password" element={
        <ProtectedRoute roles={['RESTAURANT_OWNER', 'MANAGER', 'KITCHEN', 'WAITER', 'CASHIER']}>
          <ChangePassword />
        </ProtectedRoute>
      } />
      <Route path="/menu" element={<CustomerMenu />} />
      <Route path="/kitchen" element={
        <ProtectedRoute roles={['RESTAURANT_OWNER', 'KITCHEN']}>
          <KitchenDisplay />
        </ProtectedRoute>
      } />
      <Route path="*" element={<Navigate to="/owner" replace />} />
    </Routes>
  );
}
