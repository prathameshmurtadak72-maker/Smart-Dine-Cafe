import { useEffect, useMemo, useState } from 'react';

export default function CustomerMenu() {
  const [menu, setMenu] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const [cart, setCart] = useState({});
  const [customerNote, setCustomerNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderMessage, setOrderMessage] = useState('');
  const [onlinePaymentOrder, setOnlinePaymentOrder] = useState(null);
  const [placedOrder, setPlacedOrder] = useState(null);
  const [orderError, setOrderError] = useState('');
  const [tracking, setTracking] = useState(null);
  const [customerKey] = useState(() => {
    let key = localStorage.getItem('smart-dine-customer-key');
    if (!key) {
      key = window.crypto?.randomUUID?.() ||
        'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
          const r = Math.random() * 16 | 0;
          return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
        });
      localStorage.setItem('smart-dine-customer-key', key);
    }
    return key;
  });
  const [customerName, setCustomerName] = useState(
    () => localStorage.getItem('smart-dine-customer-name') || ''
  );
  const [customerPhone, setCustomerPhone] = useState(
    () => localStorage.getItem('smart-dine-customer-phone') || ''
  );
  const [customerHistory, setCustomerHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [wifiPassword, setWifiPassword] = useState('');
  const [wifiLoading, setWifiLoading] = useState(false);
  const [wifiError, setWifiError] = useState('');

  const customerHistorySummary = useMemo(() => {
    const orders = Array.isArray(customerHistory) ? customerHistory : [];
    const itemTotals = new Map();

    orders.forEach(order => {
      (order.items || []).forEach(item => {
        const name = String(item.itemName || '').trim();
        const quantity = Number(item.quantity || 0);

        if (name && quantity > 0) {
          itemTotals.set(name, (itemTotals.get(name) || 0) + quantity);
        }
      });
    });

    return {
      totalOrders: orders.length,
      totalSpent: orders.reduce(
        (sum, order) => sum + Number(order.totalAmount || 0), 0
      ),
      favoriteItems: [...itemTotals.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
    };
  }, [customerHistory]);
  const tableToken = new URLSearchParams(
    window.location.search
  ).get('table');

  useEffect(() => {
    if (!tableToken) {
      setError('Invalid QR code. Table token missing.');
      setLoading(false);
      return;
    }

    fetch(`/api/v1/public/menu/${encodeURIComponent(tableToken)}`)
      .then(async response => {
        if (!response.ok) {
          throw new Error('Menu could not be loaded. Please try again.');
        }
        return response.json();
      })
      .then(data => { setMenu(data); document.title = data.restaurantName || 'Your Restaurant'; })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [tableToken]);

  useEffect(() => {
    if (!tableToken) return;

    const storageKey = `smart-dine-active-order:${tableToken}`;

    try {
      const savedOrder = sessionStorage.getItem(storageKey);
      if (savedOrder) {
        setTracking(JSON.parse(savedOrder));
      }
    } catch {
      sessionStorage.removeItem(storageKey);
    }
  }, [tableToken]);

  useEffect(() => {
    if (!tracking?.id || !tableToken) return;
    if (tracking.status === 'SERVED' || tracking.status === 'CANCELLED') return;

    let active = true;

    const refreshTracking = async () => {
      try {
        const response = await fetch(
          `/api/v1/public/orders/${encodeURIComponent(tracking.id)}/tracking?qrToken=${encodeURIComponent(tableToken)}`
        );

        if (!response.ok) return;

        const data = await response.json();
        if (!active) return;

        const updated = {
          id: data.id,
          orderNumber: data.orderNumber,
          tableLabel: data.tableLabel,
          status: data.status,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt
        };

        sessionStorage.setItem(
          `smart-dine-active-order:${tableToken}`,
          JSON.stringify(updated)
        );

        setTracking(previous => {
          if (
            previous?.status === updated.status &&
            previous?.updatedAt === updated.updatedAt
          ) {
            return previous;
          }
          return updated;
        });
      } catch {
        // Keep the last known order status if the network is temporarily unavailable.
      }
    };

    refreshTracking();
    const timer = window.setInterval(refreshTracking, 5000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [tracking?.id, tracking?.status, tableToken]);
  const menuItems = useMemo(
    () => menu?.categories?.flatMap(category => category.items || []) || [],
    [menu]
  );

  const cartItems = menuItems
    .filter(item => cart[item.id]?.quantity > 0)
    .map(item => ({
      ...item,
      quantity: cart[item.id].quantity
    }));

  const cartItemCount = cartItems.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const subtotal = cartItems.reduce(
    (total, item) => total + Number(item.price) * item.quantity,
    0
  );
  const estimatedTaxRate = menu?.taxEnabled ? Number(menu.taxRate || 0) : 0;
  const estimatedTax = Number((subtotal * estimatedTaxRate / 100).toFixed(2));
  const estimatedTotal = subtotal + estimatedTax;
  const onlinePaymentUri = onlinePaymentOrder && menu?.upiId
    ? `upi://pay?pa=${encodeURIComponent(menu.upiId)}&pn=${encodeURIComponent(menu.upiPayeeName || menu.restaurantName)}&am=${Number(onlinePaymentOrder.totalAmount).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`${menu.restaurantName} Order ${onlinePaymentOrder.orderNumber || ''}`)}`
    : '';

  function updateQuantity(item, change) {
    setCart(previous => {
      const currentQuantity = previous[item.id]?.quantity || 0;
      const nextQuantity = Math.max(0, currentQuantity + change);
      const updated = { ...previous };

      if (nextQuantity === 0) {
        delete updated[item.id];
      } else {
        updated[item.id] = { quantity: nextQuantity };
      }

      return updated;
    });

    setOrderMessage('');
    setOrderError('');
  }

  async function revealWifiPassword() {
    if (!tableToken || wifiLoading) return;
    setWifiLoading(true);
    setWifiError('');
    try {
      const response = await fetch(`/api/v1/public/menu/${encodeURIComponent(tableToken)}/wifi`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || data.detail || 'Wi-Fi password is unavailable. Please ask the cafe team.');
      }
      setWifiPassword(data.password || '');
      if (!data.password) setWifiError('Wi-Fi password is not configured. Please ask the cafe team.');
    } catch (err) {
      setWifiError(err.message);
    } finally {
      setWifiLoading(false);
    }
  }

  async function loadCustomerHistory() {
    if (!tableToken || !customerKey) return;

    setHistoryLoading(true);
    setHistoryError('');

    try {
      const response = await fetch(
        `/api/v1/public/orders/history?qrToken=${encodeURIComponent(tableToken)}&customerKey=${encodeURIComponent(customerKey)}`
      );

      const data = await response.json().catch(() => []);

      if (!response.ok) {
        throw new Error(data.message || data.detail || 'Order history could not be loaded.');
      }

      setCustomerHistory(Array.isArray(data) ? data : []);
    } catch (err) {
      setHistoryError(err.message);
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    if (tableToken && customerKey) {
      loadCustomerHistory();
    }
  }, [tableToken, customerKey]);
  async function placeOrder() {
    if (!cartItems.length || placingOrder) return;

    if (!customerName.trim()) {
      setOrderError('Please enter your name.');
      return;
    }

    if (!/^[0-9+() -]{7,20}$/.test(customerPhone.trim())) {
      setOrderError('Please enter a valid mobile number.');
      return;
    }

    localStorage.setItem('smart-dine-customer-name', customerName.trim());
    localStorage.setItem('smart-dine-customer-phone', customerPhone.trim());

    setPlacingOrder(true);
    setOrderError('');
    setOrderMessage('');

    try {
      const response = await fetch('/api/v1/public/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          qrToken: tableToken,
          items: cartItems.map(item => ({
            menuItemId: item.id,
            quantity: item.quantity
          })),
          customerNote: customerNote.trim(),
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerKey,
          paymentMethod
        })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.message ||
          data.detail ||
          'Order could not be placed. Please try again.'
        );
      }

      const newTracking = {
        id: data.id,
        orderNumber: data.orderNumber,
        tableLabel: menu?.tableLabel || '',
        status: data.status || 'PLACED',
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.createdAt || new Date().toISOString()
      };

      sessionStorage.setItem(
        `smart-dine-active-order:${tableToken}`,
        JSON.stringify(newTracking)
      );
      setTracking(newTracking);
      setOrderMessage(`Order #${data.orderNumber} placed successfully! Total: INR ${Number(data.totalAmount).toFixed(2)}`);
      setPlacedOrder(data);
      setOnlinePaymentOrder(paymentMethod === 'ONLINE' ? data : null);

      setCart({});
      setCustomerNote('');
      setPaymentMethod('CASH');
      await loadCustomerHistory();
    } catch (err) {
      setOrderError(err.message);
    } finally {
      setPlacingOrder(false);
    }
  }

  if (loading) {
    return (
      <main className="customer-menu menu-state">
        <div className="menu-loader">
          <span className="menu-loader-icon">S</span>
          <h2>Preparing your experience</h2>
          <p>Loading our delicious menu...</p>
          <div className="menu-loading-line" />
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="customer-menu menu-state">
        <div className="menu-state-card">
          <span className="menu-state-icon">!</span>
          <h2>Menu unavailable</h2>
          <p role="alert">{error}</p>
          <button onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="customer-menu luxury-customer-menu">
      <header className="customer-header luxury-customer-header">
        <div className="customer-brand-mark">{menu.restaurantName?.trim()?.charAt(0)?.toUpperCase() || 'R'}</div>
        <span className="menu-eyebrow">THE ART OF DINING</span>
        <h1>{menu.restaurantName}</h1>
        <div className="menu-gold-divider">
          <span>✦</span>
        </div>
        <p className="menu-welcome">
          An exceptional dining experience awaits you.
        </p>
        <div className="menu-table-info">
          <span>TABLE {menu.tableLabel}</span>
          <span className="menu-info-divider">·</span>
          <span>{menu.seats} SEATS</span>
        </div>
      </header>

      <section className="menu-intro">
        <span className="menu-eyebrow">CURATED FOR YOU</span>
        <h2>Discover Our Menu</h2>
        <p>
          Fresh flavours, beautiful ingredients and unforgettable taste.
        </p>
      </section>

      {menu.wifiEnabled && menu.wifiSsid && (
        <section className="customer-wifi-card" aria-label="Guest Wi-Fi details">
          <span className="menu-eyebrow">COMPLIMENTARY GUEST WI-FI</span>
          <strong>{menu.wifiSsid}</strong>
          {wifiPassword ? (
            <div className="customer-wifi-password">
              <span>Wi-Fi Password</span>
              <strong>{wifiPassword}</strong>
              <button type="button" onClick={() => {
                if (navigator.clipboard?.writeText) {
                  navigator.clipboard.writeText(wifiPassword).catch(() => {});
                }
              }}>Copy Password</button>
            </div>
          ) : (
            <button type="button" className="customer-wifi-reveal" onClick={revealWifiPassword} disabled={wifiLoading}>
              {wifiLoading ? 'Loading Password...' : 'Show Wi-Fi Password'}
            </button>
          )}
          {wifiError && <p className="customer-wifi-error" role="alert">{wifiError}</p>}
        </section>
      )}

      {menu.categories?.length ? (
        <>
          <nav className="menu-category-nav" aria-label="Menu categories">
            {menu.categories.map((category, index) => (
              <a className="menu-category-nav-card" key={category.id} href={`#menu-category-${category.id}`}>
                {category.imageUrl ? (
                  <img src={category.imageUrl} alt="" loading="lazy" />
                ) : (
                  <span className="menu-category-nav-placeholder" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                )}
                <span>{category.name}</span>
              </a>
            ))}
          </nav>
          <div className="menu-categories">
          {menu.categories.map((category, index) => (
            <section className="menu-category" id={`menu-category-${category.id}`} key={category.id}>
              <div className="menu-category-heading">
                <span className="menu-category-number">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3>{category.name}</h3>
                  {category.description && <p>{category.description}</p>}
                </div>
              </div>

              <div className="menu-items">
                {category.items?.map(item => {
                  const quantity = cart[item.id]?.quantity || 0;

                  return (
                    <article className="menu-item" key={item.id}>
                      {item.imageUrl && (
                        <div className="menu-item-image">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            loading="lazy"
                            onError={event => {
                              event.currentTarget.style.display = 'none';
                            }}
                          />
                        </div>
                      )}
                      <div className="menu-item-details">
                        <div className="menu-item-title-row">
                          <span
                            className={`menu-food-indicator ${
                              item.veg ? 'is-veg' : 'is-nonveg'
                            }`}
                            aria-label={
                              item.veg ? 'Vegetarian' : 'Non vegetarian'
                            }
                          />
                          <h4>{item.name}</h4>
                        </div>

                        {item.description && <p>{item.description}</p>}

                        <span className="menu-food-type">
                          {item.veg ? 'VEGETARIAN' : 'NON-VEGETARIAN'}
                        </span>

                        <div className="menu-item-price">
                          <span>PRICE</span>
                          <strong>₹{Number(item.price).toFixed(2)}</strong>
                        </div>

                        <div className="menu-item-actions">
                          {quantity === 0 ? (
                            <button
                              className="menu-add-button"
                              onClick={() => updateQuantity(item, 1)}
                            >
                              + Add to Cart
                            </button>
                          ) : (
                            <div className="menu-quantity-control">
                              <button
                                aria-label={`Decrease ${item.name}`}
                                onClick={() => updateQuantity(item, -1)}
                              >
                                −
                              </button>
                              <strong>{quantity}</strong>
                              <button
                                aria-label={`Increase ${item.name}`}
                                onClick={() => updateQuantity(item, 1)}
                              >
                                +
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                    </article>
                  );
                })}
              </div>
            </section>
          ))}
          </div>
        </>
      ) : (
        <div className="menu-empty">
          <span>✦</span>
          <h3>Our menu is being prepared</h3>
          <p>No menu items are available right now.</p>
        </div>
      )}

      {tracking && (
        <section className="live-tracking-panel" aria-live="polite">
          <div className="live-tracking-heading">
            <div>
              <span className="menu-eyebrow">LIVE ORDER TRACKING</span>
              <h2>Order #{tracking.orderNumber}</h2>
              <p>Table {tracking.tableLabel || menu.tableLabel}</p>
            </div>
            <span className={`tracking-status-pill tracking-${tracking.status?.toLowerCase()}`}>
              {tracking.status}
            </span>
          </div>

          {tracking.status === 'CANCELLED' ? (
            <p className="tracking-cancelled-message">
              This order has been cancelled. Please contact the restaurant team for assistance.
            </p>
          ) : (
            <>
              <div className="tracking-progress">
                {['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'].map((step, index) => {
                  const currentIndex = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'].indexOf(tracking.status);
                  const completed = currentIndex >= index;

                  return (
                    <div
                      className={`tracking-step ${completed ? 'is-complete' : ''}`}
                      key={step}
                    >
                      <span className="tracking-step-dot">
                        {completed ? '✓' : index + 1}
                      </span>
                      <span>{step}</span>
                    </div>
                  );
                })}
              </div>
              <p className="tracking-live-note">
                Your order status updates automatically.
              </p>
            </>
          )}
        </section>
      )}
      <section className="customer-history-panel">
        <div className="menu-cart-heading">
          <h2>My Order History</h2>
          <button
            type="button"
            onClick={() => {
              const next = !showHistory;
              setShowHistory(next);

              if (next) {
                loadCustomerHistory();
              }
            }}
          >
            {showHistory ? 'Hide History' : 'View History'}
          </button>
        </div>

        {showHistory && (
          <div className="customer-history-content">
            {historyLoading && <p>Loading your order history...</p>}

            {historyError && (
              <p className="menu-order-message" role="alert">{historyError}</p>
            )}

            {!historyLoading && !historyError && customerHistory?.length > 0 && (
              <div className="customer-history-summary">
                <div className="customer-history-stat">
                  <span>Total Orders</span>
                  <strong>{customerHistorySummary.totalOrders}</strong>
                </div>
                <div className="customer-history-stat">
                  <span>Total Spent</span>
                  <strong>INR {customerHistorySummary.totalSpent.toFixed(2)}</strong>
                </div>
                <div className="customer-history-favorites">
                  <h3>Favourite Items</h3>
                  {customerHistorySummary.favoriteItems.length > 0 ? (
                    <ul>
                      {customerHistorySummary.favoriteItems.map(([name, quantity]) => (
                        <li key={name}>{name} × {quantity}</li>
                      ))}
                    </ul>
                  ) : (
                    <p>No favourite items yet.</p>
                  )}
                </div>
              </div>
            )}
            {!historyLoading && !historyError && customerHistory?.length === 0 && (
              <p>No previous orders found. Your orders will appear here.</p>
            )}

            {customerHistory?.map(order => (
              <article className="customer-history-order" key={order.id}>
                <h3>Order #{order.orderNumber}</h3>
                <p>Date: {order.createdAt ? new Date(order.createdAt).toLocaleString() : 'N/A'}</p>
                <p>Table: {order.tableLabel || 'N/A'}</p>
                <p>Status: {order.status}</p>
                <ul>
                  {(order.items || []).map((item, index) => (
                    <li key={`${order.id}-${item.menuItemId || index}`}>
                      {item.itemName} × {item.quantity} — INR {Number(item.lineTotal || 0).toFixed(2)}
                    </li>
                  ))}
                </ul>
                <strong>Total: INR {Number(order.totalAmount || 0).toFixed(2)}</strong>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="menu-cart-panel" id="customer-cart">
        <div className="menu-cart-heading">
          <h2>Your Cart</h2>
          <span>
            {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="customer-details-panel">
          <h3>Your Details</h3>
          <label>
            Name
            <input
              type="text"
              maxLength={100}
              value={customerName}
              onChange={event => setCustomerName(event.target.value)}
              placeholder="Enter your name"
              autoComplete="name"
            />
          </label>
          <label>
            Mobile Number
            <input
              type="tel"
              maxLength={20}
              value={customerPhone}
              onChange={event => setCustomerPhone(event.target.value)}
              placeholder="Enter your mobile number"
              autoComplete="tel"
            />
          </label>
        </div>
        {cartItems.length === 0 ? (
          <p>Your cart is empty. Add something delicious!</p>
        ) : (
          <>
            {cartItems.map(item => (
              <div className="menu-cart-line" key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <p>
                    ₹{Number(item.price).toFixed(2)} × {item.quantity}
                  </p>
                </div>

                <div className="menu-quantity-control">
                  <button
                    aria-label={`Decrease ${item.name}`}
                    onClick={() => updateQuantity(item, -1)}
                  >
                    −
                  </button>
                  <strong>{item.quantity}</strong>
                  <button
                    aria-label={`Increase ${item.name}`}
                    onClick={() => updateQuantity(item, 1)}
                  >
                    +
                  </button>
                </div>

                <strong>
                  ₹{(Number(item.price) * item.quantity).toFixed(2)}
                </strong>
              </div>
            ))}

            <div className="customer-payment-method">
              <h3>Payment Method</h3>
              <label><input type="radio" name="paymentMethod" value="CASH" checked={paymentMethod === 'CASH'} onChange={event => setPaymentMethod(event.target.value)} /> Cash at counter</label>
              <label><input type="radio" name="paymentMethod" value="ONLINE" checked={paymentMethod === 'ONLINE'} onChange={event => setPaymentMethod(event.target.value)} /> Online payment (UPI)</label>
              {!menu.upiId && <p>Online payment is not configured yet. Please choose cash or ask the cafe owner to add its UPI ID.</p>}
              {menu.upiId && <p>For online orders, a QR code with the exact final bill amount will appear after placing the order.</p>}
            </div>

            <textarea
              className="menu-note-input"
              placeholder="Special instructions (optional)"
              maxLength={500}
              value={customerNote}
              onChange={event => setCustomerNote(event.target.value)}
            />

            <div className="menu-cart-total">
              <span>Item subtotal</span>
              <strong>₹{subtotal.toFixed(2)}</strong>
            </div>
            {estimatedTaxRate > 0 && (
              <div className="menu-cart-total">
                <span>GST / Tax ({estimatedTaxRate.toFixed(2)}%)</span>
                <strong>₹{estimatedTax.toFixed(2)}</strong>
              </div>
            )}
            <div className="menu-cart-total">
              <span>Final payable amount</span>
              <strong>₹{estimatedTotal.toFixed(2)}</strong>
            </div>

            <button
              className="menu-order-button"
              onClick={placeOrder}
              disabled={placingOrder || cartItems.length === 0}
            >
              {placingOrder ? 'Placing Order...' : 'Place Order'}
            </button>
          </>
        )}

        {orderError && (
          <p className="menu-order-message" role="alert">
            {orderError}
          </p>
        )}

        {orderMessage && (
          <div className="menu-order-message" role="status">
            {orderMessage}
          </div>
        )}
        {placedOrder && (
          <section className="customer-order-bill" aria-label="Order bill summary">
            <h3>Order Bill Summary · #{placedOrder.orderNumber}</h3>
            <div><span>Actual item price / subtotal</span><strong>₹{Number(placedOrder.subtotal || 0).toFixed(2)}</strong></div>
            {Number(placedOrder.taxRate || 0) > 0 && (
              <div><span>GST / Tax ({Number(placedOrder.taxRate).toFixed(2)}%)</span><strong>₹{Number(placedOrder.taxAmount || 0).toFixed(2)}</strong></div>
            )}
            <div className="customer-order-bill-total"><span>Final amount payable</span><strong>₹{Number(placedOrder.totalAmount || 0).toFixed(2)}</strong></div>
            <p>These are the saved amounts for this order.</p>
          </section>
        )}
        {onlinePaymentOrder && menu.upiId && (
          <section className="customer-upi-payment" aria-label="Pay online">
            <h3>Pay this exact bill by UPI</h3>
            <p>Order #{onlinePaymentOrder.orderNumber} · Amount ₹{Number(onlinePaymentOrder.totalAmount).toFixed(2)}</p>
            <img
              src={`/api/v1/public/orders/${onlinePaymentOrder.id}/payment-qr?qrToken=${encodeURIComponent(tableToken)}`}
              alt="UPI QR code for this exact order amount"
              width="260"
              height="260"
            />
            <a className="menu-order-button customer-upi-open" href={onlinePaymentUri}>Open UPI App & Pay ₹{Number(onlinePaymentOrder.totalAmount).toFixed(2)}</a>
            <p>After payment, show the successful transaction to the cafe staff. Your order is marked PAID only after the owner verifies the payment.</p>
          </section>
        )}
      </section>

      <footer className="customer-footer luxury-customer-footer">
        <div className="menu-gold-divider">
          <span>✦</span>
        </div>
        <h3>{menu.restaurantName}</h3>
        <p>Thank you for choosing us.</p>
        <span className="menu-footer-caption">
          MADE WITH CARE · SERVED WITH LOVE
        </span>
      </footer>
    </main>
  );
}
