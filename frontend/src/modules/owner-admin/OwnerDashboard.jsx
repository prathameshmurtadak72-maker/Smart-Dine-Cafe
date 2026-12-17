import { useEffect, useState, useRef } from 'react';
import { api } from '../../services/api/client.js';

const NEXT_STATUS = {
  PLACED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
  SERVED: [],
  CANCELLED: []
};

function buildCustomerProfiles(orders) {
  const profiles = new Map();

  (orders || []).forEach(order => {
    const name = (order.customerName || 'Customer').trim();
    const phone = (order.customerPhone || '').trim();
    const phoneDigits = phone.replace(/\D/g, '');
    const key = phoneDigits
      ? `phone:${phoneDigits}`
      : name.toLowerCase() !== 'customer'
        ? `name:${name.toLowerCase()}`
        : `order:${order.id}`;

    if (!profiles.has(key)) {
      profiles.set(key, {
        id: key,
        name,
        phone,
        totalOrders: 0,
        totalSpent: 0,
        dates: [],
        tables: new Set(),
        items: new Map()
      });
    }

    const profile = profiles.get(key);
    profile.totalOrders += 1;
    profile.totalSpent += Number(order.totalAmount || 0);

    if (order.createdAt) {
      profile.dates.push(order.createdAt);
    }

    if (order.tableLabel) {
      profile.tables.add(order.tableLabel);
    }

    (order.items || []).forEach(item => {
      const itemName = item.itemName || 'Unknown item';
      const quantity = Number(item.quantity || 0);
      profile.items.set(
        itemName,
        (profile.items.get(itemName) || 0) + quantity
      );
    });
  });

  return Array.from(profiles.values()).map(profile => {
    const dates = profile.dates
      .map(date => new Date(date))
      .filter(date => !Number.isNaN(date.getTime()))
      .sort((a, b) => a - b);

    const favourites = Array.from(profile.items.entries())
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    return {
      ...profile,
      firstOrderAt: dates.length ? dates[0].toISOString() : null,
      lastOrderAt: dates.length ? dates[dates.length - 1].toISOString() : null,
      tables: Array.from(profile.tables),
      favourites
    };
  }).sort((a, b) => b.totalSpent - a.totalSpent);
}
export default function OwnerDashboard() {
  const [tables, setTables] = useState(null);
  const [orders, setOrders] = useState(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [orderDateFilter, setOrderDateFilter] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerResults, setCustomerResults] = useState(null);
  const [customerSearchLoading, setCustomerSearchLoading] = useState(false);
  const [customerSearchError, setCustomerSearchError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [qrUrl, setQrUrl] = useState('');
  const [updatingOrder, setUpdatingOrder] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const knownOrderIds = useRef(null);
  const [newOrderIds, setNewOrderIds] = useState([]);
  const [ordersPanelExpanded, setOrdersPanelExpanded] = useState(true);
  const [orderPage, setOrderPage] = useState(0);
  const audioContextRef = useRef(null);

  function enableOrderSound() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      setError('Audio is not supported by this browser.');
      return;
    }

    const context = new AudioContextClass();
    audioContextRef.current = context;
    context.resume().then(() => setSoundEnabled(true));
  }

  function playOrderSound() {
    const context = audioContextRef.current;
    if (!context || context.state !== 'running') return;

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.25, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      context.currentTime + 0.5
    );

    oscillator.start();
    oscillator.stop(context.currentTime + 0.5);
  }

  async function loadTables() {
    try {
      setTables(await api('/owner/tables'));
    } catch (e) {
      setError(e.message);
    }
  }

  async function loadOrders() {
    try {
      const latestOrders = await api('/owner/orders');

      if (knownOrderIds.current !== null) {
        const previousIds = new Set(knownOrderIds.current);
        const incomingOrders = latestOrders
          .filter(order => !previousIds.has(order.id))
          .map(order => order.id);

        if (incomingOrders.length > 0) {
          playOrderSound();
          setNewOrderIds(current => [
            ...new Set([...current, ...incomingOrders])
          ]);
        }
      }

      knownOrderIds.current = latestOrders.map(order => order.id);
      setOrders(latestOrders);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }

  async function searchCustomers(e) {
    e.preventDefault();

    const searchValue = customerSearch.trim();
    if (!searchValue) {
      setCustomerSearchError('Enter a customer name or mobile number.');
      setCustomerResults(null);
      return;
    }

    setCustomerSearchLoading(true);
    setCustomerSearchError('');

    try {
      const results = await api(
        '/owner/orders/customers?search=' + encodeURIComponent(searchValue)
      );
      setCustomerResults(Array.isArray(results) ? results : []);
    } catch (err) {
      setCustomerSearchError(err.message);
      setCustomerResults(null);
    } finally {
      setCustomerSearchLoading(false);
    }
  }

  async function refreshDashboard() {
    await Promise.all([loadTables(), loadOrders()]);
  }

  useEffect(() => {
    refreshDashboard();

    const orderRefreshTimer = setInterval(() => {
      loadOrders();
    }, 10000);

    return () => clearInterval(orderRefreshTimer);
  }, []);

  useEffect(() => {
    return () => {
      if (qrUrl) URL.revokeObjectURL(qrUrl);
    };
  }, [qrUrl]);

  async function saveTable(e) {
    e.preventDefault();

    const form = e.target;
    const d = new FormData(form);

    const body = {
      label: d.get('label').trim(),
      seats: Number(d.get('seats'))
    };

    setBusy(true);
    setError('');

    try {
      if (editingId) {
        await api(`/owner/tables/${editingId}`, body, 'PUT');
      } else {
        await api('/owner/tables', body);
      }

      setEditingId(null);
      form.reset();
      document.querySelector('#table-seats').value = '4';
      await loadTables();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function editTable(table) {
    setEditingId(table.id);
    document.querySelector('#table-name').value = table.label;
    document.querySelector('#table-seats').value = table.seats;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function deleteTable(id) {
    if (!window.confirm('Are you sure you want to delete this table?')) return;

    try {
      await api(`/owner/tables/${id}`, undefined, 'DELETE');
      await loadTables();
    } catch (e) {
      setError(e.message);
    }
  }

  async function showQr(id) {
    try {
      const blob = await api(`/owner/tables/${id}/qr`);

      if (qrUrl) URL.revokeObjectURL(qrUrl);

      setQrUrl(URL.createObjectURL(blob));
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }

  async function regenerateQr(id) {
    if (!window.confirm('Regenerate QR? Old QR will stop working.')) return;

    try {
      await api(`/owner/tables/${id}/qr/regenerate`, undefined, 'POST');
      await showQr(id);
    } catch (e) {
      setError(e.message);
    }
  }

  function closeQr() {
    if (qrUrl) URL.revokeObjectURL(qrUrl);
    setQrUrl('');
  }

  async function updateOrderStatus(order, status) {
    if (status === 'CANCELLED' &&
        !window.confirm(`Cancel order #${order.orderNumber}?`)) {
      return;
    }

    setUpdatingOrder(order.id);
    setError('');

    try {
      await api(
        `/owner/orders/${order.id}/status`,
        { status },
        'PUT'
      );

      setNewOrderIds(current => current.filter(id => id !== order.id));
      await loadOrders();
    } catch (e) {
      setError(e.message);
    } finally {
      setUpdatingOrder(null);
    }
  }

  function formatDate(value) {
    if (!value) return 'Date unavailable';

    return new Date(value).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
  }

                const filteredOrders = (orders || []).filter(order => {
    const matchesSearch = String(order.orderNumber ?? '')
      .toLowerCase()
      .includes(orderSearch.trim().toLowerCase());

    const matchesStatus =
      orderStatusFilter === 'ALL' ||
      order.status === orderStatusFilter;

    const orderDate = order.createdAt
      ? new Date(order.createdAt).toLocaleDateString('en-CA')
      : '';

    const matchesDate =
      !orderDateFilter || orderDate === orderDateFilter;

    return matchesSearch && matchesStatus && matchesDate;
  });

  const ORDERS_PER_PAGE = 4;
  const orderPageCount = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
  const visibleOrders = filteredOrders.slice(
    orderPage * ORDERS_PER_PAGE,
    (orderPage + 1) * ORDERS_PER_PAGE
  );
  useEffect(() => {
    if (orderPage >= orderPageCount) setOrderPage(orderPageCount - 1);
  }, [orderPage, orderPageCount]);

  const exportOrdersCsv = () => {
    const quote = value =>
      '"' + String(value ?? '').replace(/"/g, '""') + '"';

    const rows = [
      ['Order Number', 'Date', 'Table', 'Status', 'Items', 'Total Amount', 'Customer Note'],
      ...filteredOrders.map(order => [
        order.orderNumber ?? '',
        order.createdAt ?? '',
        order.tableLabel ?? '',
        order.status ?? '',
        (order.items || []).map(item =>
          `${item.itemName} x ${item.quantity}`
        ).join('; '),
        order.totalAmount ?? 0,
        order.customerNote ?? ''
      ])
    ];

    const csv = '\uFEFF' + rows.map(row =>
      row.map(quote).join(',')
    ).join('\r\n');

    const blob = new Blob([csv], {
      type: 'text/csv;charset=utf-8;'
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'smart-dine-orders.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const printOrderBill = order => {
    const popup = window.open('', '_blank', 'width=600,height=750');

    if (!popup) {
      window.alert('Please allow pop-ups to print the bill.');
      return;
    }

    const escapeHtml = value =>
      String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[char]));

    const itemRows = (order.items || []).map(item => `
      <tr>
        <td>${escapeHtml(item.itemName)}</td>
        <td>${Number(item.quantity || 0)}</td>
        <td>â‚¹${Number(item.unitPrice || 0).toFixed(2)}</td>
        <td>â‚¹${Number(item.lineTotal || 0).toFixed(2)}</td>
      </tr>
    `).join('');

    popup.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>Smart Dine - Order Bill</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 28px; color: #222; }
          h1, h2 { text-align: center; }
          h1 { margin-bottom: 4px; }
          .muted { text-align: center; color: #666; }
          .details { margin: 24px 0; line-height: 1.8; }
          table { width: 100%; border-collapse: collapse; }
          th, td { padding: 10px 5px; border-bottom: 1px solid #ddd; text-align: left; }
          th { background: #f2f5f2; }
          .total { text-align: right; margin-top: 22px; font-size: 20px; font-weight: bold; }
          .note { margin-top: 20px; }
          .footer { margin-top: 35px; text-align: center; color: #666; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <h1>SMART DINE</h1>
        <p class="muted">Customer Order Bill</p>
        <div class="details">
          <strong>Order:</strong> #${escapeHtml(order.orderNumber ?? 'Pending')}<br>
          <strong>Date:</strong> ${escapeHtml(order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : '')}<br>
          <strong>Table:</strong> ${escapeHtml(order.tableLabel || 'N/A')}<br>
          <strong>Status:</strong> ${escapeHtml(order.status)}
        </div>
        <table>
          <thead>
            <tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr>
          </thead>
          <tbody>${itemRows}</tbody>
        </table>
        <p class="total">Total: â‚¹${Number(order.totalAmount || 0).toFixed(2)}</p>
        ${order.customerNote ? `<p class="note"><strong>Note:</strong> ${escapeHtml(order.customerNote)}</p>` : ''}
        <p class="footer">Thank you for visiting!</p>
      </body>
      </html>
    `);

    popup.document.close();
    popup.focus();
    popup.print();
  };

  return (
    <main className="owner-dashboard">
      <header className="owner-header">
        <div>
          <h1>Smart Dine</h1>
          <p>Restaurant Owner Dashboard</p>
        </div>

        <button
          type="button"
          onClick={() => {
            sessionStorage.clear();
            location.assign('/login');
          }}
        >
          Sign out
        </button>
      </header>

      {error && <p role="alert">{error}</p>}

      <section className="owner-section">
        <div className="section-heading">
          <div>
            <h2>Orders Dashboard</h2>
            <p>Manage incoming customer orders</p>
          </div>

          <button
            type="button"
            onClick={enableOrderSound}
            disabled={soundEnabled}
          >
            {soundEnabled ? 'Sound Enabled' : 'Enable Sound'}
          </button>

          <button type="button" onClick={loadOrders}>
            Refresh Orders
          </button>
        </div>

        {orders === null ? (
          <p>Loading orders...</p>
        ) : orders.length === 0 ? (
          <p>No orders received yet.</p>
        ) : (
          <>
            <div className="order-summary">
              <div className="summary-card">
                <span>Total Orders</span>
                <strong>{orders.length}</strong>
              </div>

              <div className="summary-card">
                <span>Pending Orders</span>
                <strong>{orders.filter(o => o.status === 'PLACED').length}</strong>
              </div>

              <div className="summary-card">
                <span>Preparing Orders</span>
                <strong>{orders.filter(o => o.status === 'PREPARING').length}</strong>
              </div>

              <div className="summary-card">
                <span>Ready Orders</span>
                <strong>{orders.filter(o => o.status === 'READY').length}</strong>
              </div>

              <div className="summary-card">
                <span>Served Orders</span>
                <strong>{orders.filter(o => o.status === 'SERVED').length}</strong>
              </div>

              <div className="summary-card">
                <span>Active Orders</span>
                <strong>
                  {orders.filter(o =>
                    !['SERVED', 'CANCELLED'].includes(o.status)
                  ).length}
                </strong>
              </div>

              <div className="summary-card">
                <span>Total Revenue</span>
                <strong>
                  â‚¹{orders
                    .filter(o => o.status === 'SERVED')
                    .reduce((total, o) => total + Number(o.totalAmount || 0), 0)
                    .toFixed(2)}
                </strong>
              </div>
            </div>

            <section className="revenue-analytics">
              <div className="analytics-heading">
                <h2>Revenue Analytics</h2>
                <span>Based on served orders</span>
              </div>

              {(() => {
                const now = new Date();

                const servedOrders = orders.filter(
                  o => o.status === 'SERVED' && o.createdAt
                );

                const getRevenue = (start, end) =>
                  servedOrders
                    .filter(o => {
                      const date = new Date(o.createdAt);
                      return date >= start && date < end;
                    })
                    .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

                const daily = Array.from({ length: 7 }, (_, index) => {
                  const date = new Date(now);
                  date.setHours(0, 0, 0, 0);
                  date.setDate(date.getDate() - (6 - index));

                  const end = new Date(date);
                  end.setDate(end.getDate() + 1);

                  return {
                    label: date.toLocaleDateString('en-IN', { weekday: 'short' }),
                    value: getRevenue(date, end)
                  };
                });

                const today = new Date(now);
                today.setHours(0, 0, 0, 0);

                const mondayOffset = (today.getDay() + 6) % 7;
                const currentWeek = new Date(today);
                currentWeek.setDate(currentWeek.getDate() - mondayOffset);

                const weekly = Array.from({ length: 4 }, (_, index) => {
                  const start = new Date(currentWeek);
                  start.setDate(start.getDate() - (3 - index) * 7);

                  const end = new Date(start);
                  end.setDate(end.getDate() + 7);

                  return {
                    label: `${start.getDate()}/${start.getMonth() + 1}`,
                    value: getRevenue(start, end)
                  };
                });

                const dailyMax = Math.max(1, ...daily.map(d => d.value));
                const weeklyMax = Math.max(1, ...weekly.map(w => w.value));

                return (
                  <>
                    <div className="analytics-grid">
                      <div className="analytics-card">
                        <h3>Daily Revenue</h3>
                        <p>Last 7 days</p>
                        <div className="revenue-chart">
                          {daily.map((day, index) => (
                            <div className="revenue-bar-item" key={index}>
                              <strong>â‚¹{day.value.toFixed(0)}</strong>
                              <div className="revenue-bar-track">
                                <div
                                  className="revenue-bar daily-bar"
                                  style={{ height: `${Math.max(4, day.value / dailyMax * 100)}%` }}
                                />
                              </div>
                              <span>{day.label}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="analytics-card">
                        <h3>Weekly Revenue</h3>
                        <p>Last 4 weeks</p>
                        <div className="revenue-chart">
                          {weekly.map((week, index) => (
                            <div className="revenue-bar-item" key={index}>
                              <strong>â‚¹{week.value.toFixed(0)}</strong>
                              <div className="revenue-bar-track">
                                <div
                                  className="revenue-bar weekly-bar"
                                  style={{ height: `${Math.max(4, week.value / weeklyMax * 100)}%` }}
                                />
                              </div>
                              <span>{week.label}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </section>
            <section className="order-insights">
              <div className="analytics-heading">
                <h2>Order Analytics &amp; Insights</h2>
                <span>Live insights from your orders</span>
              </div>

              {(() => {
                const now = new Date();
                const todayStart = new Date(now);
                todayStart.setHours(0, 0, 0, 0);

                const tomorrow = new Date(todayStart);
                tomorrow.setDate(tomorrow.getDate() + 1);

                const validOrders = orders.filter(
                  o => o.status !== 'CANCELLED'
                );

                const todayOrders = validOrders.filter(o => {
                  const date = new Date(o.createdAt);
                  return date >= todayStart && date < tomorrow;
                });

                const servedOrders = validOrders.filter(
                  o => o.status === 'SERVED'
                );

                const todayServedOrders = todayOrders.filter(
                  o => o.status === 'SERVED'
                );

                const todayRevenue = todayServedOrders.reduce(
                  (sum, o) => sum + Number(o.totalAmount || 0), 0
                );

                const averageOrderValue = servedOrders.length
                  ? servedOrders.reduce(
                      (sum, o) => sum + Number(o.totalAmount || 0), 0
                    ) / servedOrders.length
                  : 0;

                const itemStats = {};

                servedOrders.forEach(order => {
                  (order.items || []).forEach(item => {
                    const name = item.itemName || 'Unknown Item';
                    if (!itemStats[name]) {
                      itemStats[name] = { quantity: 0, revenue: 0 };
                    }
                    itemStats[name].quantity += Number(item.quantity || 0);
                    itemStats[name].revenue += Number(item.lineTotal || 0);
                  });
                });

                const topOrdered = Object.entries(itemStats)
                  .sort((a, b) => b[1].quantity - a[1].quantity)
                  .slice(0, 5);

                const topSelling = Object.entries(itemStats)
                  .sort((a, b) => b[1].revenue - a[1].revenue)
                  .slice(0, 5);

  return (
                  <>
                    <div className="insight-summary-grid">
                      <div className="insight-stat-card">
                        <span>Today's Orders</span>
                        <strong>{todayOrders.length}</strong>
                      </div>

                      <div className="insight-stat-card">
                        <span>Today's Revenue</span>
                        <strong>â‚¹{todayRevenue.toFixed(2)}</strong>
                      </div>

                      <div className="insight-stat-card">
                        <span>Average Order Value</span>
                        <strong>â‚¹{averageOrderValue.toFixed(2)}</strong>
                      </div>
                    </div>

                    <div className="insight-ranking-grid">
                      <div className="insight-ranking-card">
                        <h3>Most Ordered Items</h3>
                        <p>Top 5 by quantity sold</p>

                        {topOrdered.length === 0 ? (
                          <div className="insight-empty">
                            No served item data yet.
                          </div>
                        ) : (
                          <div className="insight-list">
                            {topOrdered.map(([name, stats], index) => (
                              <div className="insight-row" key={name}>
                                <span className="insight-rank">{index + 1}</span>
                                <span className="insight-item-name">{name}</span>
                                <strong>{stats.quantity} sold</strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="insight-ranking-card">
                        <h3>Top Selling Items</h3>
                        <p>Top 5 by sales revenue</p>

                        {topSelling.length === 0 ? (
                          <div className="insight-empty">
                            No served item data yet.
                          </div>
                        ) : (
                          <div className="insight-list">
                            {topSelling.map(([name, stats], index) => (
                              <div className="insight-row" key={name}>
                                <span className="insight-rank">{index + 1}</span>
                                <span className="insight-item-name">{name}</span>
                                <strong>â‚¹{stats.revenue.toFixed(2)}</strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}
            </section>

            <section className="customer-search-section">
              <div className="analytics-heading">
                <h2>Customer Search &amp; Order History</h2>
                <span>Search customers by name or mobile number</span>
              </div>

              <form className="customer-search-form" onSubmit={searchCustomers}>
                <input
                  type="search"
                  placeholder="Enter customer name or mobile number..."
                  value={customerSearch}
                  onChange={e => setCustomerSearch(e.target.value)}
                />
                <button type="submit" disabled={customerSearchLoading}>
                  {customerSearchLoading ? 'Searching...' : 'Search Customer'}
                </button>
                <button
                  type="button"
                  className="filter-clear-button"
                  onClick={() => {
                    setCustomerSearch('');
                    setCustomerResults(null);
                    setCustomerSearchError('');
                  }}
                >
                  Clear
                </button>
              </form>

              {customerSearchError && (
                <p className="customer-search-error" role="alert">
                  {customerSearchError}
                </p>
              )}

              {customerResults !== null && (
                <div className="customer-search-results">
                  <p className="order-filter-count">
                    Found {customerResults.length} matching order(s).
                  </p>

                                      {customerResults.length > 0 && (
                      <div className="customer-profile-grid">
                        {buildCustomerProfiles(customerResults).map(profile => (
                          <article className="customer-profile-card" key={profile.id}>
                            <div className="customer-profile-heading">
                              <div>
                                <h3>{profile.name}</h3>
                                <span>{profile.phone || 'Mobile not available'}</span>
                              </div>
                              <span className="customer-profile-count">
                                {profile.totalOrders} order(s)
                              </span>
                            </div>

                            <div className="customer-profile-stats">
                              <div>
                                <span>Total Spent</span>
                                <strong>₹{profile.totalSpent.toFixed(2)}</strong>
                              </div>
                              <div>
                                <span>Tables Used</span>
                                <strong>{profile.tables.length}</strong>
                              </div>
                            </div>

                            <div className="customer-profile-dates">
                              <p><strong>First Order:</strong> {profile.firstOrderAt ? formatDate(profile.firstOrderAt) : 'N/A'}</p>
                              <p><strong>Latest Order:</strong> {profile.lastOrderAt ? formatDate(profile.lastOrderAt) : 'N/A'}</p>
                              <p><strong>Tables:</strong> {profile.tables.join(', ') || 'N/A'}</p>
                            </div>

                            <div className="customer-profile-favourites">
                              <strong>Favourite Items</strong>
                              {profile.favourites.length > 0 ? (
                                <ul>
                                  {profile.favourites.map(item => (
                                    <li key={item.name}>
                                      {item.name} <span>× {item.quantity}</span>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p>No item details available.</p>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
{customerResults.length === 0 ? (
                    <p>No customer orders found for this search.</p>
                  ) : (
                    <div className="customer-search-list">
                      {customerResults.map(order => (
                        <article className="customer-search-order" key={order.id}>
                          <div className="order-top">
                            <div>
                              <h3>{order.customerName || 'Customer'}</h3>
                              <span className="order-date">
                                {order.customerPhone || 'Mobile not available'}
                              </span>
                            </div>
                            <span className={`status-badge status-${order.status.toLowerCase()}`}>
                              {order.status}
                            </span>
                          </div>

                          <p><strong>Order:</strong> #{order.orderNumber ?? 'N/A'}</p>
                          <p><strong>Date:</strong> {formatDate(order.createdAt)}</p>
                          <p><strong>Table:</strong> {order.tableLabel || 'N/A'}</p>

                          <div className="order-items">
                            <strong>Items</strong>
                            {(order.items || []).map((item, index) => (
                              <p key={`${order.id}-${index}`}>
                                {item.itemName} × {item.quantity} — ₹{Number(item.lineTotal || 0).toFixed(2)}
                              </p>
                            ))}
                          </div>

                          <strong>Total: ₹{Number(order.totalAmount || 0).toFixed(2)}</strong>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            <div className="order-management-toolbar">
              <input
                type="text"
                placeholder="Search order number..."
                value={orderSearch}
                onChange={e => { setOrderSearch(e.target.value); setOrderPage(0); }}
              />

              <select
                value={orderStatusFilter}
                onChange={e => { setOrderStatusFilter(e.target.value); setOrderPage(0); }}
              >
                <option value="ALL">All Statuses</option>
                <option value="PLACED">Pending</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="PREPARING">Preparing</option>
                <option value="READY">Ready</option>
                <option value="SERVED">Served</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              <input
                type="date"
                value={orderDateFilter}
                onChange={e => { setOrderDateFilter(e.target.value); setOrderPage(0); }}
                aria-label="Filter orders by date"
              />

              <button type="button" onClick={exportOrdersCsv}>
                Export CSV
              </button>

              <button
                type="button"
                className="filter-clear-button"
                onClick={() => {
                  setOrderSearch('');
                  setOrderStatusFilter('ALL');
                  setOrderDateFilter('');
                  setOrderPage(0);
                }}
              >
                Clear Filters
              </button>
            </div>

            <p className="order-filter-count">
              Showing {filteredOrders.length === 0 ? 0 : orderPage * ORDERS_PER_PAGE + 1}–{Math.min((orderPage + 1) * ORDERS_PER_PAGE, filteredOrders.length)} of {filteredOrders.length} filtered orders ({orders.length} total)
            </p>

            <div className="orders-panel-controls" aria-label="Order panel controls">
              <span className="orders-panel-hint">Showing up to 4 orders per page</span>
              <div className="orders-panel-buttons">
                <button type="button" onClick={() => setOrderPage(page => Math.max(0, page - 1))} disabled={!ordersPanelExpanded || orderPage === 0} aria-label="Previous 4 orders" title="Previous 4 orders">↑</button>
                <button type="button" onClick={() => setOrderPage(page => Math.min(orderPageCount - 1, page + 1))} disabled={!ordersPanelExpanded || orderPage >= orderPageCount - 1} aria-label="Next 4 orders" title="Next 4 orders">↓</button>
                <button type="button" onClick={() => setOrdersPanelExpanded(value => !value)} aria-expanded={ordersPanelExpanded} aria-controls="orders-viewport">
                  {ordersPanelExpanded ? 'Hide orders' : 'Show orders'} {ordersPanelExpanded ? '⌃' : '⌄'}
                </button>
              </div>
            </div>

            {ordersPanelExpanded && (
            <div className="orders-viewport" id="orders-viewport">
              <div className="orders-list">
              {visibleOrders.map(order => (
                                <article
                  className={`order-card ${newOrderIds.includes(order.id) ? 'order-card-new' : ''}`}
                  key={order.id}
                >
                  <div className="order-top">
                    <div>
                      <h3>Order #{order.orderNumber ?? 'Pending'}</h3>
                      <span className="order-date">
                        {formatDate(order.createdAt)}
                      </span>
                    </div>

                    <div className="order-badges">
                      {newOrderIds.includes(order.id) && (
                        <span className="new-order-badge">NEW</span>
                      )}
                      <span className={`status-badge status-${order.status.toLowerCase()}`}>
                        {order.status}
                      </span>
                    </div>
                  </div>

                  <p><strong>Table:</strong> {order.tableLabel || 'N/A'}</p>

                  <div className="order-items">
                    <strong>Items</strong>

                    {order.items?.map((item, index) => (
                      <div className="order-item" key={`${item.menuItemId}-${index}`}>
                        <span>{item.itemName} Ã— {item.quantity}</span>
                        <strong>â‚¹{Number(item.lineTotal).toFixed(2)}</strong>
                      </div>
                    ))}
                  </div>

                  {order.customerNote && (
                    <p className="customer-note">
                      <strong>Customer note:</strong> {order.customerNote}
                    </p>
                  )}

                  <div className="order-total">
                    <span>Total Amount</span>
                    <strong>â‚¹{Number(order.totalAmount).toFixed(2)}</strong>
                  </div>

                  <div className="order-print-action">
                    <button
                      type="button"
                      onClick={() => printOrderBill(order)}
                    >
                      Print Bill
                    </button>
                  </div>

                  {NEXT_STATUS[order.status]?.length > 0 && (
                    <div className="order-actions">
                      {NEXT_STATUS[order.status].map(status => (
                        <button
                          key={status}
                          type="button"
                          disabled={updatingOrder === order.id}
                          className={status === 'CANCELLED' ? 'cancel-button' : ''}
                          onClick={() => updateOrderStatus(order, status)}
                        >
                          {updatingOrder === order.id
                            ? 'Please wait...'
                            : status === 'CANCELLED'
                              ? 'Cancel Order'
                              : `Mark ${status}`}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              ))}
              </div>
            </div>
            )}
          </>
        )}
      </section>

      <section className="owner-section">
        <h2>Manage Tables</h2>
        <p>Add, edit and manage your restaurant tables.</p>

        <form onSubmit={saveTable}>
          <label>
            Table name
            <input
              id="table-name"
              name="label"
              required
              maxLength="30"
              placeholder="Example: T1"
            />
          </label>

          <label>
            Seats
            <input
              id="table-seats"
              name="seats"
              type="number"
              min="1"
              max="50"
              defaultValue="4"
              required
            />
          </label>

          <button type="submit" disabled={busy}>
            {busy
              ? 'Please wait...'
              : editingId
                ? 'Update table'
                : 'Add table'}
          </button>

          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                document.querySelector('#table-name').value
                   
 = '';
                document.querySelector('#table-seats').value = '4';
              }}
            >
              Cancel edit
            </button>
          )}
        </form>

        {qrUrl && (
          <section className="qr-panel">
            <h2>Table QR Code</h2>
            <img src={qrUrl} alt="Table QR Code" width="300" height="300" />
            <p>
              <a href={qrUrl} download="table-qr.png">
                Download QR Code
              </a>
            </p>
            <button type="button" onClick={closeQr}>Close QR</button>
          </section>
        )}

        {tables === null ? (
          <p>Loading tables...</p>
        ) : tables.length === 0 ? (
          <p>Add your first table above.</p>
        ) : (
          <>
            <h2>All Tables ({tables.length})</h2>
            <div className="table-list">
              {tables.map(t => (
                <article className="table-card" key={t.id}>
                  <div>
                    <strong>{t.label}</strong>
                    <p>{t.seats} seats</p>
                  </div>
                  <div className="table-actions">
                    <button type="button" onClick={() => editTable(t)}>Edit</button>
                    <button type="button" onClick={() => deleteTable(t.id)}>Delete</button>
                    <button type="button" onClick={() => showQr(t.id)}>View QR</button>
                    <button type="button" onClick={() => regenerateQr(t.id)}>Regenerate QR</button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
}

        


