import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../../services/api/client.js';
import { useRestaurantBranding } from '../../hooks/useRestaurantBranding.js';

const NEXT_KITCHEN_STATUS = {
  PLACED: 'ACCEPTED',
  ACCEPTED: 'PREPARING',
  PREPARING: 'READY'
};
const ACTIVE_STATUSES = new Set(['PLACED', 'ACCEPTED', 'PREPARING', 'READY']);

function currentRole() {
  try {
    const token = sessionStorage.getItem('token');
    if (!token) return null;
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(Array.from(atob(payload), c =>
      '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''))).role || null;
  } catch { return null; }
}

function formatTime(value) {
  if (!value) return 'Time unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Time unavailable'
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function KitchenDisplay() {
  const restaurantName = useRestaurantBranding();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const role = currentRole();

  const loadOrders = useCallback(async (silent = false) => {
    if (!sessionStorage.getItem('token')) return;
    if (!silent) setRefreshing(true);
    try {
      const result = await api('/kitchen/orders');
      setOrders(Array.isArray(result) ? result : []);
      setLastUpdated(new Date());
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Could not load kitchen orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
    const timer = window.setInterval(() => loadOrders(true), 5000);
    return () => window.clearInterval(timer);
  }, [loadOrders]);

  async function advanceOrder(order) {
    const nextStatus = NEXT_KITCHEN_STATUS[order.status];
    if (!nextStatus || updatingId) return;
    setUpdatingId(order.id);
    setError('');
    try {
      await api(`/kitchen/orders/${order.id}/status`, { status: nextStatus }, 'PUT');
      await loadOrders(true);
    } catch (requestError) {
      setError(requestError.message || 'Could not update order status.');
    } finally {
      setUpdatingId(null);
    }
  }

  if (!sessionStorage.getItem('token')) return <Navigate to="/login" replace />;

  const activeOrders = orders
    .filter(order => ACTIVE_STATUSES.has(order.status))
    .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

  return (
    <main className="kitchen-display">
      <header className="kitchen-header">
        <div>
          <p className="kitchen-eyebrow">{restaurantName}</p>
          <h1>Kitchen Display</h1>
          <p>Live order queue · refreshes automatically every 5 seconds</p>
        </div>
        <div className="kitchen-header-actions">
          <Link to="/change-password" className="kitchen-back-link">Change Password</Link>
          {role === 'RESTAURANT_OWNER' && <Link to="/owner" className="kitchen-back-link">Owner Dashboard</Link>}
          <button type="button" onClick={() => loadOrders()} disabled={refreshing}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <button type="button" onClick={() => { sessionStorage.clear(); location.assign('/login'); }}>
            Sign out
          </button>
        </div>
      </header>

      <section className="kitchen-summary" aria-live="polite">
        <strong>{activeOrders.length}</strong>
        <span>Active kitchen orders</span>
        {lastUpdated && <small>Updated {lastUpdated.toLocaleTimeString()}</small>}
      </section>

      {error && <p className="kitchen-error" role="alert">{error}</p>}
      {loading ? (
        <p className="kitchen-empty">Loading orders…</p>
      ) : activeOrders.length === 0 ? (
        <p className="kitchen-empty">No active orders. New customer orders will appear here automatically.</p>
      ) : (
        <section className="kitchen-order-grid" aria-label="Active kitchen orders">
          {activeOrders.map(order => (
            <article className={`kitchen-order-card kitchen-status-${order.status.toLowerCase()}`} key={order.id}>
              <header>
                <div>
                  <h2>Order #{order.orderNumber ?? 'Pending'}</h2>
                  <p>{order.tableLabel || 'Table'} · {formatTime(order.createdAt)}</p>
                </div>
                <span className="kitchen-status-pill">{order.status}</span>
              </header>
              <ul>
                {(order.items || []).map((item, index) => (
                  <li key={`${item.menuItemId || item.itemName}-${index}`}>
                    <strong>{item.quantity}×</strong>
                    <span>{item.itemName}</span>
                  </li>
                ))}
              </ul>
              {order.customerNote && (
                <p className="kitchen-note"><strong>Customer note:</strong> {order.customerNote}</p>
              )}
              {NEXT_KITCHEN_STATUS[order.status] ? (
                <button
                  type="button"
                  className="kitchen-next-button"
                  disabled={updatingId === order.id}
                  onClick={() => advanceOrder(order)}
                >
                  {updatingId === order.id ? 'Updating…' : order.status === 'PLACED'
                    ? 'Accept Order'
                    : order.status === 'ACCEPTED'
                      ? 'Start Preparing'
                      : 'Mark Ready'}
                </button>
              ) : (
                <p className="kitchen-ready-note">Preparation complete · waiting for service</p>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
