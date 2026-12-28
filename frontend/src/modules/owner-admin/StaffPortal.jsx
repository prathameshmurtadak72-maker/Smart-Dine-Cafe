import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../../services/api/client.js';
import { useRestaurantBranding } from '../../hooks/useRestaurantBranding.js';

function readRole() {
  try {
    const token = sessionStorage.getItem('token');
    if (!token) return null;
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(Array.from(atob(payload), c =>
      '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''))).role || null;
  } catch { return null; }
}

const formatINR = value => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2
}).format(Number(value) || 0);

export default function StaffPortal() {
  const restaurantName = useRestaurantBranding();
  const role = readRole();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadOrders = useCallback(async () => {
    try {
      const result = await api('/staff/orders');
      setOrders(Array.isArray(result) ? result : []);
      setError('');
    } catch (e) { setError(e.message || 'Could not load staff orders.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    loadOrders();
    const timer = window.setInterval(loadOrders, 10000);
    return () => window.clearInterval(timer);
  }, [loadOrders]);

  async function updateStatus(order, status) {
    setBusyId(order.id); setError(''); setMessage('');
    try {
      await api(`/staff/orders/${order.id}/status`, { status }, 'PUT');
      setMessage(`Order #${order.orderNumber} updated to ${status}.`);
      await loadOrders();
    } catch (e) { setError(e.message || 'Could not update order.'); }
    finally { setBusyId(null); }
  }

  async function confirmPayment(order) {
    if (!window.confirm(`Confirm payment received for order #${order.orderNumber}?`)) return;
    setBusyId(order.id); setError(''); setMessage('');
    try {
      await api(`/staff/orders/${order.id}/payment-status`, { status: 'PAID' }, 'PUT');
      setMessage(`Payment for order #${order.orderNumber} marked paid.`);
      await loadOrders();
    } catch (e) { setError(e.message || 'Could not confirm payment.'); }
    finally { setBusyId(null); }
  }

  if (!sessionStorage.getItem('token')) return <Navigate to="/login" replace />;
  if (!['MANAGER', 'WAITER', 'CASHIER'].includes(role)) {
    return <Navigate to={role === 'KITCHEN' ? '/kitchen' : '/owner'} replace />;
  }

  const title = role === 'MANAGER' ? 'Manager Portal' : role === 'WAITER' ? 'Waiter Portal' : 'Cashier Portal';
  const visibleOrders = orders.filter(order =>
    role === 'CASHIER' ? order.paymentStatus !== 'PAID' && order.status !== 'CANCELLED'
      : role === 'WAITER' ? order.status === 'READY'
        : !['SERVED', 'CANCELLED'].includes(order.status));

  return (
    <main className="owner-dashboard">
      <header className="owner-header">
        <div><h1>{title}</h1><p>{restaurantName} · Staff workspace · {role}</p></div>
        <Link to="/change-password" className="owner-kitchen-link">Change Password</Link>
        <button type="button" onClick={() => { sessionStorage.clear(); location.assign('/login'); }}>Sign out</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <section className="owner-section">
        <div className="section-heading">
          <div><h2>{role === 'CASHIER' ? 'Pending Payments' : role === 'WAITER' ? 'Orders Ready to Serve' : 'Active Orders'}</h2>
            <p>Automatically refreshes every 10 seconds.</p></div>
          <button type="button" onClick={loadOrders} disabled={loading}>Refresh</button>
        </div>
        {loading ? <p>Loading orders…</p> : visibleOrders.length === 0 ? (
          <p>No orders need your attention right now.</p>
        ) : (
          <div className="staff-list">
            {visibleOrders.map(order => (
              <article className="staff-list-item" key={order.id}>
                <div>
                  <strong>Order #{order.orderNumber} · {order.tableLabel}</strong>
                  <p>{order.status} · Payment: {order.paymentStatus}</p>
                  <p>{(order.items || []).map(item => `${item.quantity}× ${item.itemName}`).join(', ')}</p>
                  <strong>{formatINR(order.totalAmount)}</strong>
                </div>
                <div className="staff-actions">
                  {role === 'MANAGER' && (
                    <>
                      {order.status === 'PLACED' && <button disabled={busyId === order.id} onClick={() => updateStatus(order, 'ACCEPTED')}>Accept</button>}
                      {order.status === 'ACCEPTED' && <button disabled={busyId === order.id} onClick={() => updateStatus(order, 'PREPARING')}>Start Preparing</button>}
                      {order.status === 'PREPARING' && <button disabled={busyId === order.id} onClick={() => updateStatus(order, 'READY')}>Mark Ready</button>}
                      {order.status === 'READY' && <button disabled={busyId === order.id} onClick={() => updateStatus(order, 'SERVED')}>Mark Served</button>}
                    </>
                  )}
                  {role === 'WAITER' && order.status === 'READY' && (
                    <button disabled={busyId === order.id} onClick={() => updateStatus(order, 'SERVED')}>Mark Served</button>
                  )}
                  {role === 'CASHIER' && order.paymentStatus !== 'PAID' && (
                    <button disabled={busyId === order.id} onClick={() => confirmPayment(order)}>Confirm Payment Received</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
