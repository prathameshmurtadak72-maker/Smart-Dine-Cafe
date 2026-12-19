import { Routes, Route, Navigate } from 'react-router-dom';
import AuthPage from './modules/authentication/AuthPage.jsx';
import OwnerDashboard from './modules/owner-admin/OwnerDashboard.jsx';
import CustomerMenu from './modules/customer-menu/CustomerMenu.jsx';
import KitchenDisplay from './modules/kitchen/KitchenDisplay.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage key="login" />} />
      <Route path="/register" element={<AuthPage key="register" register />} />

      <Route
        path="/owner"
        element={
          sessionStorage.getItem('token')
            ? <OwnerDashboard />
            : <Navigate to="/login" />
        }
      />

      <Route path="/menu" element={<CustomerMenu />} />

      <Route path="/kitchen" element={<KitchenDisplay />} />

      <Route path="*" element={<Navigate to="/owner" />} />
    </Routes>
  );
}
