import { useEffect, useState, useRef } from 'react';
import { api } from '../../services/api/client.js';
import { useRestaurantBranding } from '../../hooks/useRestaurantBranding.js';

const NEXT_STATUS = {
  PLACED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
  SERVED: [],
  CANCELLED: []
};

const formatINR = value => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
}).format(Number(value) || 0);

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
  const restaurantName = useRestaurantBranding();
  const [activeSection, setActiveSection] = useState('overview');
  const [menuCategories, setMenuCategories] = useState([]);
  const [expandedMenuCategoryId, setExpandedMenuCategoryId] = useState(null);
  const [menuItems, setMenuItems] = useState([]);
  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [editingMenuItemId, setEditingMenuItemId] = useState(null);
  const [menuBusy, setMenuBusy] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [imageUploadMessage, setImageUploadMessage] = useState('');
  const [menuError, setMenuError] = useState('');
  const [tables, setTables] = useState(null);
  const [wifiSettings, setWifiSettings] = useState({ enabled: false, ssid: '', password: '', passwordConfigured: false, clearPassword: false });
  const [wifiBusy, setWifiBusy] = useState(false);
  const [wifiError, setWifiError] = useState('');
  const [billingSettings, setBillingSettings] = useState({ taxEnabled: false, taxRate: '0', upiId: '', upiPayeeName: '' });
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingMessage, setBillingMessage] = useState('');
  const [orders, setOrders] = useState(null);
  const [orderTaxRates, setOrderTaxRates] = useState({});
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
  const [expandedOrderDayKey, setExpandedOrderDayKey] = useState(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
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

  async function loadBillingSettings() {
    try { setBillingSettings(await api('/owner/settings/billing')); setBillingMessage(''); }
    catch (e) { setBillingMessage(e.message); }
  }

  async function saveBillingSettings(event) {
    event.preventDefault(); setBillingBusy(true); setBillingMessage('');
    try {
      const saved = await api('/owner/settings/billing', { ...billingSettings, taxRate: Number(billingSettings.taxRate || 0) }, 'PUT');
      setBillingSettings(saved); setBillingMessage('Billing settings saved. New orders will use these settings.');
    } catch (e) { setBillingMessage(e.message); }
    finally { setBillingBusy(false); }
  }

  async function loadWifiSettings() {
    try {
      setWifiSettings(await api('/owner/settings/wifi'));
      setWifiError('');
    } catch (e) {
      setWifiError(e.message);
    }
  }

  async function saveWifiSettings(event) {
    event.preventDefault();
    setWifiBusy(true);
    setWifiError('');
    try {
      const saved = await api('/owner/settings/wifi', { ...wifiSettings, password: wifiSettings.password || null }, 'PUT');
      setWifiSettings(saved);
      setWifiError('Wi-Fi settings saved successfully.');
    } catch (e) {
      setWifiError(e.message);
    } finally {
      setWifiBusy(false);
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

  async function loadMenu() {
    try {
      const [categories, items] = await Promise.all([api('/owner/menu/categories'), api('/owner/menu/items')]);
      setMenuCategories(Array.isArray(categories) ? categories : []);
      setMenuItems(Array.isArray(items) ? items : []);
      setMenuError('');
    } catch (e) { setMenuError(e.message); }
  }

  async function saveMenuCategory(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = { name: String(data.get('categoryName') || '').trim(), description: String(data.get('categoryDescription') || '').trim(), imageUrl: String(data.get('categoryImageUrl') || '').trim(), displayOrder: Number(data.get('categoryOrder') || 0), active: true };
    setMenuBusy(true); setMenuError('');
    try {
      await api(editingCategoryId ? `/owner/menu/categories/${editingCategoryId}` : '/owner/menu/categories', body, editingCategoryId ? 'PUT' : 'POST');
      setEditingCategoryId(null); form.reset(); await loadMenu();
    } catch (e) { setMenuError(e.message); } finally { setMenuBusy(false); }
  }

  async function uploadMenuImage(event) {
    const file = event.target.files?.[0];
    const form = event.currentTarget.form;
    if (!file) return;
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
    if (!cloudName || !uploadPreset) {
      setMenuError('Food photo upload setup pending: add Cloudinary cloud name and unsigned upload preset in frontend/.env.');
      event.target.value = '';
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setMenuError('Choose a JPG, PNG or WEBP food photo.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMenuError('Food photo must be 5 MB or smaller.');
      event.target.value = '';
      return;
    }
    setImageUploading(true);
    setImageUploadMessage('');
    setMenuError('');
    try {
      const payload = new FormData();
      payload.append('file', file);
      payload.append('upload_preset', uploadPreset);
      payload.append('folder', 'smart-dine/menu');
      const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: 'POST',
        body: payload
      });
      const result = await response.json();
      if (!response.ok || !result.secure_url) {
        throw new Error(result.error?.message || 'Cloudinary upload failed.');
      }
      const fieldName = event.target.dataset.targetField || 'imageUrl';
      const imageField = form?.elements?.[fieldName];
      if (imageField) imageField.value = result.secure_url;
      setImageUploadMessage(fieldName === 'categoryImageUrl'
        ? 'Category photo uploaded. Save the category to publish it on the customer menu.'
        : 'Photo uploaded. Save the food item to publish it on the customer menu.');
    } catch (error) {
      setMenuError(error.message || 'Food photo upload failed.');
    } finally {
      setImageUploading(false);
      event.target.value = '';
    }
  }

  async function saveMenuItem(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = { categoryId: String(data.get('categoryId') || ''), name: String(data.get('itemName') || '').trim(), description: String(data.get('itemDescription') || '').trim(), price: Number(data.get('itemPrice')), imageUrl: String(data.get('imageUrl') || '').trim(), veg: data.get('veg') === 'on', available: data.get('available') === 'on', displayOrder: Number(data.get('itemOrder') || 0) };
    setMenuBusy(true); setMenuError('');
    try {
      await api(editingMenuItemId ? `/owner/menu/items/${editingMenuItemId}` : '/owner/menu/items', body, editingMenuItemId ? 'PUT' : 'POST');
      setEditingMenuItemId(null); form.reset(); await loadMenu();
    } catch (e) { setMenuError(e.message); } finally { setMenuBusy(false); }
  }

  async function toggleMenuItem(item) {
    setMenuBusy(true); setMenuError('');
    try {
      await api(`/owner/menu/items/${item.id}`, { categoryId: item.categoryId, name: item.name, description: item.description || '', price: item.price, imageUrl: item.imageUrl || '', veg: item.veg, available: !item.available, displayOrder: item.displayOrder || 0 }, 'PUT');
      await loadMenu();
    } catch (e) { setMenuError(e.message); } finally { setMenuBusy(false); }
  }

  async function deleteMenuItem(id) {
    if (!window.confirm('Delete this menu item?')) return;
    try { await api(`/owner/menu/items/${id}`, undefined, 'DELETE'); await loadMenu(); }
    catch (e) { setMenuError(e.message); }
  }

  async function deleteMenuCategory(id) {
    if (!window.confirm('Delete this category? Categories used by items may not be deletable.')) return;
    try { await api(`/owner/menu/categories/${id}`, undefined, 'DELETE'); await loadMenu(); }
    catch (e) { setMenuError(e.message); }
  }

  async function refreshDashboard() {
    await Promise.all([loadTables(), loadOrders(), loadMenu(), loadWifiSettings(), loadBillingSettings()]);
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

  async function saveOrderTax(order) {
    const rawRate = orderTaxRates[order.id] ?? String(order.taxRate ?? 0);
    const taxRate = Number(rawRate);
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
      setError('GST / Tax percentage must be between 0 and 100.');
      return;
    }
    setUpdatingOrder(order.id);
    setError('');
    try {
      const updated = await api(`/owner/orders/${order.id}/tax`, { taxRate }, 'PUT');
      setOrders(current => (current || []).map(item => item.id === order.id ? updated : item));
      setOrderTaxRates(current => ({ ...current, [order.id]: String(updated.taxRate ?? 0) }));
    } catch (e) {
      setError(e.message);
    } finally {
      setUpdatingOrder(null);
    }
  }

  function sendCustomerWhatsApp(order, messageType) {
    const rawPhone = String(order.customerPhone || '').trim();
    let phone = rawPhone.replace(/\D/g, '');
    if (phone.length === 10) phone = '91' + phone;
    else if (phone.length === 11 && phone.startsWith('0')) phone = '91' + phone.slice(1);

    if (phone.length < 10 || phone.length > 15) {
      setError('Customer mobile number is missing or invalid for WhatsApp.');
      return;
    }

    const cafeName = restaurantName;
    const customerName = (order.customerName || 'Customer').trim();
    let message = '';

    if (messageType === 'bill') {
      const itemLines = (order.items || []).map(item =>
        `• ${item.itemName} x ${item.quantity}: ${formatINR(item.lineTotal)}`
      ).join('\n');
      const paymentLine = order.paymentStatus === 'PAID'
        ? 'Payment status: PAID'
        : `Payment status: UNPAID\nPlease complete your payment at the counter${billingSettings.upiId ? ` or UPI ID: ${billingSettings.upiId}` : ''}.`;
      message = `Hello ${customerName}!\nYour bill from *${cafeName}* is ready.\n\nOrder: #${order.orderNumber}\n${itemLines ? itemLines + '\n\n' : ''}Subtotal: ${formatINR(order.subtotal)}\nGST / Tax (${Number(order.taxRate || 0).toFixed(2)}%): ${formatINR(order.taxAmount)}\n*Total Payable: ${formatINR(order.totalAmount)}*\n${paymentLine}\n\nThank you for choosing ${cafeName}!`;
    } else {
      message = `Hello ${customerName}!\nWe have received your payment of ${formatINR(order.totalAmount)} for order #${order.orderNumber}.\n\nThank you for visiting *${cafeName}*. We truly appreciate your visit. Hope to serve you again soon!\n\nHave a wonderful day!\n— Team ${cafeName}`;
    }

    const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  }

  async function confirmOrderPayment(order) {
    if (!window.confirm(`Confirm that payment for order #${order.orderNumber} has actually been received?`)) return;
    setUpdatingOrder(order.id);
    setError('');
    try {
      await api(`/owner/orders/${order.id}/payment-status`, { status: 'PAID' }, 'PUT');
      await loadOrders();
    } catch (e) {
      setError(e.message);
    } finally {
      setUpdatingOrder(null);
    }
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

  const getOrderDayKey = value => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'unknown-date';
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  };
  const todayOrderDayKey = getOrderDayKey(new Date());
  const orderDayGroupsMap = new Map();
  filteredOrders.forEach(order => {
    const key = getOrderDayKey(order.createdAt);
    if (!orderDayGroupsMap.has(key)) orderDayGroupsMap.set(key, []);
    orderDayGroupsMap.get(key).push(order);
  });
  if (!orderDayGroupsMap.has(todayOrderDayKey)) orderDayGroupsMap.set(todayOrderDayKey, []);
  const orderDayGroups = Array.from(orderDayGroupsMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, dayOrders]) => {
      const date = key === 'unknown-date' ? null : new Date(key + 'T00:00:00');
      return {
        key,
        orders: dayOrders,
        label: date ? date.toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }) : 'Date not available',
        isToday: key === todayOrderDayKey
      };
    });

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

    const billTaxRate = Number(order.taxRate || 0);
    const itemRows = (order.items || []).map(item => {
      const unitPrice = Number(item.unitPrice || 0);
      const lineTotal = Number(item.lineTotal || 0);
      const quantity = Number(item.quantity || 0);
      const unitPriceWithGst = Number((unitPrice * (1 + billTaxRate / 100)).toFixed(2));
      const lineTotalWithGst = Number((lineTotal * (1 + billTaxRate / 100)).toFixed(2));
      return `
        <tr>
          <td>${escapeHtml(item.itemName)}</td>
          <td>${formatINR(unitPrice)}</td>
          <td>${billTaxRate.toFixed(2)}%</td>
          <td>${formatINR(unitPriceWithGst)}</td>
          <td>${quantity}</td>
          <td>${formatINR(lineTotalWithGst)}</td>
        </tr>
      `;
    }).join('');

    popup.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>${escapeHtml(restaurantName)} - Order Bill</title>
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
          .tax-row { text-align: right; margin-top: 8px; color: #555; }
          .note { margin-top: 20px; }
          .footer { margin-top: 35px; text-align: center; color: #666; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <h1>${escapeHtml(restaurantName)}</h1>
        <p class="muted">Customer Order Bill</p>
        <div class="details">
          <strong>Order:</strong> #${escapeHtml(order.orderNumber ?? 'Pending')}<br>
          <strong>Date:</strong> ${escapeHtml(order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : '')}<br>
          <strong>Customer:</strong> ${escapeHtml(order.customerName || 'Walk-in customer')}<br>
          <strong>Mobile:</strong> ${escapeHtml(order.customerPhone || 'Not provided')}<br>
          <strong>Payment Method:</strong> ${escapeHtml(order.paymentMethod || 'CASH')}<br>
          <strong>Payment Status:</strong> ${escapeHtml(order.paymentStatus || 'UNPAID')}<br>
          <strong>Table:</strong> ${escapeHtml(order.tableLabel || 'N/A')}<br>
          <strong>Status:</strong> ${escapeHtml(order.status)}
        </div>
        <table>
          <thead>
            <tr><th>Item</th><th>Base Price</th><th>GST (%)</th><th>Price incl. GST</th><th>Qty</th><th>Total incl. GST</th></tr>
          </thead>
          <tbody>${itemRows}</tbody>
        </table>
        <p class="tax-row">Subtotal: ${formatINR(order.subtotal)}</p>
        ${Number(order.taxRate || 0) > 0 ? `<p class="tax-row">GST / Tax (${Number(order.taxRate).toFixed(2)}%): ${formatINR(order.taxAmount)}</p>` : ""}
        <p class="total">Amount Payable: ${formatINR(order.totalAmount)}</p>
        ${order.customerNote ? `<p class="note"><strong>Note:</strong> ${escapeHtml(order.customerNote)}</p>` : ''}
        <p class="footer">Thank you for visiting!</p>
      </body>
      </html>
    `);

    popup.document.close();
    popup.focus();
    popup.print();
  };

  const activeMenuCategory = menuCategories.find(category => category.id === expandedMenuCategoryId) || (expandedMenuCategoryId === '__uncategorised' ? { id: '__uncategorised', name: 'Uncategorised' } : null) || menuCategories[0] || null;
  const activeCategoryItems = activeMenuCategory && activeMenuCategory.id !== '__uncategorised' ? menuItems.filter(item => item.categoryId === activeMenuCategory.id).sort((a, b) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0)) : [];
  const uncategorisedItems = menuItems.filter(item => !menuCategories.some(category => category.id === item.categoryId));

  return (
    <main className="owner-dashboard">
      <header className="owner-header">
        <div>
          <h1>{restaurantName}</h1>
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

      <div className="owner-workspace">
        <aside className="owner-sidebar" aria-label="Owner dashboard navigation">
          <p className="owner-sidebar-label">WORKSPACE</p>
          <button type="button" className={`owner-sidebar-link ${activeSection === 'overview' ? 'is-active' : ''}`} onClick={() => setActiveSection('overview')}><span>⌂</span> Overview</button>
          <button type="button" className={`owner-sidebar-link ${activeSection === 'orders' ? 'is-active' : ''}`} onClick={() => setActiveSection('orders')}><span>▤</span> Orders</button>
          <button type="button" className={`owner-sidebar-link ${activeSection === 'menu' ? 'is-active' : ''}`} onClick={() => setActiveSection('menu')}><span>☷</span> Menu Management</button>
          <button type="button" className={`owner-sidebar-link ${activeSection === 'customers' ? 'is-active' : ''}`} onClick={() => setActiveSection('customers')}><span>♙</span> Customers</button>
          <button type="button" className={`owner-sidebar-link ${activeSection === 'tables' ? 'is-active' : ''}`} onClick={() => setActiveSection('tables')}><span>▦</span> Tables &amp; QR Codes</button>
          <button type="button" className={`owner-sidebar-link ${activeSection === 'billing' ? 'is-active' : ''}`} onClick={() => setActiveSection('billing')}><span>₹</span> Billing &amp; UPI</button>
          <button type="button" className={`owner-sidebar-link ${activeSection === 'wifi' ? 'is-active' : ''}`} onClick={() => setActiveSection('wifi')}><span>⌁</span> Guest Wi-Fi</button>
          <p className="owner-sidebar-label owner-sidebar-label-spaced">MANAGE</p>
          <a className="owner-sidebar-link" href="/staff"><span>♧</span> Staff Management</a>
          <a className="owner-sidebar-link" href="/kitchen"><span>▤</span> Kitchen Display</a>
          <a className="owner-sidebar-link" href="/change-password"><span>⚙</span> Change Password</a>
        </aside>
        <div className={`owner-content owner-view-${activeSection}`}>
      {error && <p role="alert">{error}</p>}

      <section className="owner-section overview-dashboard-section" id="overview">
        <div className="overview-hero">
          <video className="overview-hero-video" autoPlay muted loop playsInline preload="metadata" aria-hidden="true">
            <source src="/videos/267293.mp4" type="video/mp4" />
          </video>
          <div className="overview-hero-video-overlay" aria-hidden="true" />
          <div className="overview-hero-copy">
            <span className="overview-eyebrow">{restaurantName} • OWNER STUDIO</span>
            <h2>Good to see you.</h2>
            <p>Your cafe at a glance. Track today's activity and keep every service moment running beautifully.</p>
          </div>
          <div className="overview-hero-orbit" aria-hidden="true">
            <span className="overview-orbit-ring overview-orbit-ring-one" />
            <span className="overview-orbit-ring overview-orbit-ring-two" />
            <span className="overview-orbit-core">{restaurantName.slice(0, 2).toUpperCase()}</span>
          </div>
          <span className="overview-hero-caption">HOSPITALITY, REFINED.</span>
        </div>
        <div className="overview-section-intro">
          <div>
            <span className="overview-eyebrow">LIVE SNAPSHOT</span>
            <h3>Cafe performance</h3>
          </div>
          <span className="overview-live-indicator"><i /> Live overview</span>
        </div>
        <div className="overview-summary-grid">
          <article className="overview-summary-card overview-card-orders">
            <span className="overview-card-icon" aria-hidden="true">↗</span>
            <span className="overview-card-label">Total Orders</span>
            <strong>{orders === null ? '—' : orders.length}</strong>
            <small>Orders recorded</small>
          </article>
          <article className="overview-summary-card overview-card-pending">
            <span className="overview-card-icon" aria-hidden="true">◷</span>
            <span className="overview-card-label">Pending Orders</span>
            <strong>{orders === null ? '—' : orders.filter(order => order.status === 'PLACED').length}</strong>
            <small>Awaiting preparation</small>
          </article>
          <article className="overview-summary-card overview-card-preparing">
            <span className="overview-card-icon" aria-hidden="true">✧</span>
            <span className="overview-card-label">Preparing Orders</span>
            <strong>{orders === null ? '—' : orders.filter(order => order.status === 'PREPARING').length}</strong>
            <small>Being prepared now</small>
          </article>
          <article className="overview-summary-card overview-card-menu">
            <span className="overview-card-icon" aria-hidden="true">◇</span>
            <span className="overview-card-label">Menu Categories</span>
            <strong>{menuCategories.length}</strong>
            <small>Curated menu sections</small>
          </article>
        </div>
      </section>

      <section className="owner-section orders-dashboard-section" id="orders">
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
                  {formatINR(orders
                    .filter(o => o.status === 'SERVED' && o.paymentStatus === 'PAID')
                    .reduce((total, o) => total + Number(o.totalAmount || 0), 0))}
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
                  o => o.status === 'SERVED' && o.paymentStatus === 'PAID' && o.createdAt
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
                              <strong>{formatINR(day.value)}</strong>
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
                              <strong>{formatINR(week.value)}</strong>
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

                const paidServedOrders = servedOrders.filter(
                  o => o.paymentStatus === 'PAID'
                );

                const todayServedOrders = todayOrders.filter(
                  o => o.status === 'SERVED' && o.paymentStatus === 'PAID'
                );

                const todayRevenue = todayServedOrders.reduce(
                  (sum, o) => sum + Number(o.totalAmount || 0), 0
                );

                const averageOrderValue = paidServedOrders.length
                  ? paidServedOrders.reduce(
                      (sum, o) => sum + Number(o.totalAmount || 0), 0
                    ) / paidServedOrders.length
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
                        <strong>{formatINR(todayRevenue)}</strong>
                      </div>

                      <div className="insight-stat-card">
                        <span>Average Order Value</span>
                        <strong>{formatINR(averageOrderValue)}</strong>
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
                                <strong>{formatINR(stats.revenue)}</strong>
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

            <section className="customer-search-section" id="customers">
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
                                <strong>{formatINR(profile.totalSpent)}</strong>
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
                                {item.itemName} × {item.quantity} — {formatINR(item.lineTotal)}
                              </p>
                            ))}
                          </div>

                          <strong>Total: {formatINR(order.totalAmount)}</strong>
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
                onChange={e => setOrderSearch(e.target.value)}
              />

              <select
                value={orderStatusFilter}
                onChange={e => setOrderStatusFilter(e.target.value)}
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
                onChange={e => setOrderDateFilter(e.target.value)}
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
                }}
              >
                Clear Filters
              </button>
            </div>

            <p className="order-filter-count">
              Showing {visibleOrders.length} of {filteredOrders.length} filtered orders ({orders.length} total)
            </p>

            <div className="order-day-accordion">
              {orderDayGroups.map(day => {
                const isOpen = expandedOrderDayKey === day.key;
                return (
                  <section className={`order-day-group ${isOpen ? 'is-open' : ''} ${day.isToday ? 'is-current-day' : ''}`} key={day.key}>
                    <button
                      type="button"
                      className="order-day-toggle"
                      onClick={() => setExpandedOrderDayKey(current => current === day.key ? '' : day.key)}
                      aria-expanded={isOpen}
                    >
                      <span className="order-day-heading">
                        <strong>{day.isToday ? 'Today' : day.label}</strong>
                        {day.isToday && <small>{day.label}</small>}
                      </span>
                      <span className="order-day-count">{day.orders.length} {day.orders.length === 1 ? 'order' : 'orders'}</span>
                      <span className="order-day-chevron" aria-hidden="true">{isOpen ? '−' : '+'}</span>
                    </button>
                    {isOpen && (
                      <div className="orders-viewport" id={`orders-viewport-${day.key}`}>
                        {day.orders.length === 0 ? (
                          <p className="order-day-empty">No orders received on this day.</p>
                        ) : (
                          <div className="orders-list">
                                        <div className="orders-panel-controls" aria-label="Order panel controls">
              <span className="orders-panel-hint">
                {ordersPanelExpanded ? `All ${filteredOrders.length} orders are visible` : `Showing first ${Math.min(4, filteredOrders.length)} orders`}
              </span>
              <div className="orders-panel-buttons">
                <button
                  type="button"
                  className={ordersPanelExpanded ? 'orders-toggle-button is-expanded' : 'orders-toggle-button'}
                  onClick={() => setOrdersPanelExpanded(value => !value)}
                  aria-expanded={ordersPanelExpanded}
                  aria-controls="orders-viewport"
                  aria-label={ordersPanelExpanded ? 'Collapse orders to first four' : 'Expand to show all orders'}
                  title={ordersPanelExpanded ? 'Show only first 4 orders' : 'Show all orders'}
                  disabled={filteredOrders.length <= ORDERS_PREVIEW_COUNT}
                >
                  <span className="orders-toggle-chevron" aria-hidden="true">{ordersPanelExpanded ? '⌃' : '⌄'}</span>
                  {ordersPanelExpanded ? 'Show only 4 orders' : `Show ${Math.max(0, filteredOrders.length - ORDERS_PREVIEW_COUNT)} more orders`}
                </button>
              </div>
            </div>

            <div className="orders-viewport" id="orders-viewport">
              <div className="orders-list">
              {day.orders.map(order => (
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
                        <span>{item.itemName} × {item.quantity}
                          <small className="order-item-gst-detail">GST {Number(order.taxRate || 0).toFixed(2)}% included · Base {formatINR(item.lineTotal)}</small>
                        </span>
                        <strong>{formatINR(Number((Number(item.lineTotal || 0) * (1 + Number(order.taxRate || 0) / 100)).toFixed(2)))}</strong>
                      </div>
                   ))}
                  </div>

                  {order.customerNote && (
                    <p className="customer-note">
                      <strong>Customer note:</strong> {order.customerNote}
                    </p>
                  )}

                  <div className="order-payment-summary"><span>Payment: <strong>{order.paymentMethod || 'CASH'}</strong></span><span>Status: <strong>{order.paymentStatus || 'UNPAID'}</strong></span></div>
                  {order.paymentStatus !== 'PAID' && (
                    <button type="button" className="payment-confirm-button" disabled={updatingOrder === order.id} onClick={() => confirmOrderPayment(order)}>
                      Confirm Payment Received
                    </button>
                  )}

                  <div className="order-tax-editor">
                    <label>
                      GST / Tax % for this bill
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={orderTaxRates[order.id] ?? String(order.taxRate ?? 0)}
                        onChange={event => setOrderTaxRates(current => ({ ...current, [order.id]: event.target.value }))}
                        disabled={order.paymentStatus === 'PAID' || order.status === 'CANCELLED' || updatingOrder === order.id}
                      />
                    </label>
                    <div className="order-tax-preview">
                      <span>Subtotal: {formatINR(order.subtotal)}</span>
                      <span>Tax: {formatINR(order.taxAmount)}</span>
                      <strong>Payable: {formatINR(order.totalAmount)}</strong>
                    </div>
                    <button
                      type="button"
                      className="payment-confirm-button"
                      onClick={() => saveOrderTax(order)}
                      disabled={order.paymentStatus === 'PAID' || order.status === 'CANCELLED' || updatingOrder === order.id}
                    >
                      {updatingOrder === order.id ? 'Saving...' : 'Apply GST & Update Bill'}
                    </button>
                  </div>
                  <div className="order-total">
                    <span>Total Amount</span>
                    <strong>{formatINR(order.totalAmount)}</strong>
                  </div>

                  <div className="order-print-action">
                    <button
                      type="button"
                      onClick={() => sendCustomerWhatsApp(order, 'bill')}
                      disabled={!order.customerPhone}
                      title={!order.customerPhone ? 'Customer mobile number is not available' : 'Open WhatsApp with the bill message'}
                    >
                      Send Bill on WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => printOrderBill(order)}
                    >
                      Print Bill
                    </button>
                  </div>
                  {order.paymentStatus === 'PAID' && (
                    <div className="order-print-action">
                      <button
                        type="button"
                        onClick={() => sendCustomerWhatsApp(order, 'thanks')}
                        disabled={!order.customerPhone}
                        title={!order.customerPhone ? 'Customer mobile number is not available' : 'Open WhatsApp with the thank-you message'}
                      >
                        Send Thank You Message
                      </button>
                    </div>
                  )}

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
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </>
        )}
      </section>

      <section className="owner-section wifi-settings-section" id="billing-upi">
        <div className="section-heading">
          <div>
            <h2>UPI Payment Setup</h2>
            <p>Set the cafe UPI details used to generate exact-amount payment QR codes.</p>
          </div>
        </div>
        <form className="wifi-settings-form" onSubmit={saveBillingSettings}>
          <label>
            Cafe UPI ID
            <input type="text" maxLength="120" value={billingSettings.upiId || ''} onChange={event => setBillingSettings(current => ({ ...current, upiId: event.target.value }))} placeholder="cafe@upi" />
          </label>
          <label>
            UPI account / cafe name
            <input type="text" maxLength="100" value={billingSettings.upiPayeeName || ''} onChange={event => setBillingSettings(current => ({ ...current, upiPayeeName: event.target.value }))} placeholder="Cafe name as shown in UPI app" />
          </label>
          <p className="wifi-settings-note">Payment is marked PAID only after the owner verifies receipt. UPI QR is not an automatic bank payment gateway.</p>
          <button type="submit" disabled={billingBusy}>{billingBusy ? 'Saving...' : 'Save UPI Details'}</button>
          {billingMessage && <p role="status" className="wifi-settings-feedback">{billingMessage}</p>}
        </form>
      </section>

      <section className="owner-section wifi-settings-section" id="guest-wifi">
        <div className="section-heading">
          <div>
            <h2>Guest Wi-Fi Settings</h2>
            <p>Manage the network details shown on your restaurant QR menu.</p>
          </div>
          <span className={wifiSettings.enabled ? 'wifi-status is-enabled' : 'wifi-status'}>
            {wifiSettings.enabled ? 'Enabled' : 'Hidden from guests'}
          </span>
        </div>
        <form className="wifi-settings-form" onSubmit={saveWifiSettings}>
          <label className="wifi-enabled-toggle">
            <input
              type="checkbox"
              checked={Boolean(wifiSettings.enabled)}
              onChange={event => setWifiSettings(current => ({ ...current, enabled: event.target.checked }))}
            />
            Show Wi-Fi network name on customer QR menu
          </label>
          <label>
            Network name (SSID)
            <input
              type="text"
              maxLength="80"
              value={wifiSettings.ssid || ''}
              onChange={event => setWifiSettings(current => ({ ...current, ssid: event.target.value }))}
              placeholder="Cafe Wi-Fi"
            />
          </label>
          <label>
            Wi-Fi password (owner only)
            <input
              type="password"
              maxLength="128"
              autoComplete="new-password"
              value={wifiSettings.password || ''}
              onChange={event => setWifiSettings(current => ({ ...current, password: event.target.value, clearPassword: false }))}
              placeholder={wifiSettings.passwordConfigured ? "Saved password (leave blank to keep)" : "Enter network password"}
            />
          </label>
          {wifiSettings.passwordConfigured && (
            <label className="wifi-enabled-toggle">
              <input type="checkbox" checked={Boolean(wifiSettings.clearPassword)}
                onChange={event => setWifiSettings(current => ({ ...current, clearPassword: event.target.checked, password: '' }))} />
              Remove the saved Wi-Fi password
            </label>
          )}
          <p className="wifi-settings-note">Guests can reveal this password from the QR menu when Wi-Fi is enabled. Leave the password field blank to keep the saved password.</p>
          <button type="submit" disabled={wifiBusy}>
            {wifiBusy ? 'Saving...' : 'Save Wi-Fi Settings'}
          </button>
          {wifiError && <p role="status" className="wifi-settings-feedback">{wifiError}</p>}
        </form>
      </section>

      <section className="owner-section menu-management-section" id="menu">
        <h2>Menu Management</h2>
        <p></p>
        {menuError && <p role="alert" className="customer-search-error">{menuError}</p>}
        <div className="menu-admin-grid">
          <form className="menu-admin-form" onSubmit={saveMenuCategory}>
            <h3>{editingCategoryId ? 'Edit Category' : 'Add Category'}</h3>
            <label>Category name<input name="categoryName" required maxLength="100" placeholder="Main Course" /></label>
            <label>Description<input name="categoryDescription" maxLength="500" placeholder="Category description" /></label>
            <label>Category photo URL<input name="categoryImageUrl" type="url" maxLength="1000" placeholder="https://..." /></label>
            <label>Upload category photo<input name="categoryPhoto" type="file" accept="image/jpeg,image/png,image/webp" data-target-field="categoryImageUrl" onChange={uploadMenuImage} disabled={imageUploading} /></label>
            <small className="menu-upload-hint">{imageUploading ? 'Uploading photo securely...' : imageUploadMessage || 'JPG, PNG or WEBP · maximum 5 MB'}</small>
            <label>Display order<input name="categoryOrder" type="number" min="0" defaultValue="0" /></label>
            <div className="menu-admin-actions"><button type="submit" disabled={menuBusy}>{editingCategoryId ? 'Update Category' : 'Add Category'}</button>{editingCategoryId && <button type="button" onClick={() => setEditingCategoryId(null)}>Cancel</button>}</div>
          </form>
          <form className="menu-admin-form" onSubmit={saveMenuItem}>
            <h3>{editingMenuItemId ? 'Edit Food Item' : 'Add Food Item'}</h3>
            <label>Category<select name="categoryId" required defaultValue=""><option value="" disabled>Select category</option>{menuCategories.filter(c => c.active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label>Food name<input name="itemName" required maxLength="150" placeholder="Paneer Tikka" /></label>
            <label>Description<textarea name="itemDescription" maxLength="1000" rows="2" placeholder="Food description" /></label>
            <label>Price (₹)<input name="itemPrice" type="number" min="0" step="0.01" required placeholder="180.00" /></label>
            <label>Food photo URL<input name="imageUrl" type="url" maxLength="1000" placeholder="https://..." /></label>
            <label>Upload food photo<input name="foodPhoto" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadMenuImage} disabled={imageUploading} /></label>
            <small className="menu-upload-hint">{imageUploading ? 'Uploading photo securely...' : imageUploadMessage || 'JPG, PNG or WEBP · maximum 5 MB · Cloudinary storage'}</small>
            <label>Display order<input name="itemOrder" type="number" min="0" defaultValue="0" /></label>
            <div className="menu-admin-checks"><label><input name="veg" type="checkbox" defaultChecked /> Vegetarian</label><label><input name="available" type="checkbox" defaultChecked /> Available</label></div>
            <div className="menu-admin-actions"><button type="submit" disabled={menuBusy || menuCategories.length === 0}>{editingMenuItemId ? 'Update Item' : 'Add Item'}</button>{editingMenuItemId && <button type="button" onClick={() => setEditingMenuItemId(null)}>Cancel</button>}</div>
            {menuCategories.length === 0 && <small>Create a category first.</small>}
          </form>
        </div>
        <div className="menu-category-accordion menu-category-studio">
          <div className="menu-category-accordion-heading">
            <div><h3>Browse Menu Categories</h3><p>Select a category to view only its food items.</p></div>
            <span>{menuCategories.length} categories · {menuItems.length} items</span>
          </div>
          {menuCategories.length === 0 ? (
            <p className="menu-accordion-empty">No categories yet. Add your first category above.</p>
          ) : (
            <>
              <div className="menu-category-tabs" role="tablist" aria-label="Menu categories">
                {menuCategories.map(category => {
                  const count = menuItems.filter(item => item.categoryId === category.id).length;
                  const isActive = activeMenuCategory?.id === category.id;
                  return <button type="button" role="tab" aria-selected={isActive} className={'menu-category-tab' + (isActive ? ' is-active' : '')} key={category.id} onClick={() => setExpandedMenuCategoryId(category.id)}>
                    {category.imageUrl ? <img src={category.imageUrl} alt="" loading="lazy" /> : <span className="menu-category-tab-mark" aria-hidden="true">✦</span>}
                    <span>{category.name}</span><small>{count}</small>
                  </button>;
                })}
                {uncategorisedItems.length > 0 && <button type="button" role="tab" aria-selected={activeMenuCategory?.id === '__uncategorised'} className={'menu-category-tab' + (activeMenuCategory?.id === '__uncategorised' ? ' is-active' : '')} onClick={() => setExpandedMenuCategoryId('__uncategorised')}><span className="menu-category-tab-mark">◇</span><span>Uncategorised</span><small>{uncategorisedItems.length}</small></button>}
              </div>
              <section className="menu-category-content" role="tabpanel" key={activeMenuCategory?.id || 'no-category'}>
                {activeMenuCategory?.id === '__uncategorised' ? <>
                  <div className="menu-category-content-heading"><div><h4>Uncategorised</h4><p>Items not linked to an active category</p></div></div>
                  <div className="menu-category-products menu-product-grid">
                    {uncategorisedItems.map(item => <article className="menu-admin-row menu-product-row" key={item.id}>
                      <div className="menu-product-image-wrap">{item.imageUrl ? <img src={item.imageUrl} alt={item.name} loading="lazy" /> : <div className="menu-product-placeholder">SD</div>}</div>
                      <div className="menu-admin-item-info"><div><strong>{item.name}</strong><small>₹{Number(item.price || 0).toFixed(2)} · {item.available ? 'Available' : 'Unavailable'}</small><small>{item.description || 'No description'}</small></div></div>
                      <div className="menu-admin-actions"><button type="button" onClick={() => { setEditingMenuItemId(item.id); const f = document.querySelectorAll('.menu-admin-form')[1]; f.elements.categoryId.value = item.categoryId; f.elements.itemName.value = item.name; f.elements.itemDescription.value = item.description || ''; f.elements.itemPrice.value = item.price; f.elements.imageUrl.value = item.imageUrl || ''; f.elements.itemOrder.value = item.displayOrder ?? 0; f.elements.veg.checked = Boolean(item.veg); f.elements.available.checked = Boolean(item.available); f.scrollIntoView({behavior:'smooth',block:'center'}); }}>Edit</button><button type="button" disabled={menuBusy} onClick={() => toggleMenuItem(item)}>{item.available ? 'Disable' : 'Enable'}</button><button type="button" className="cancel-button" onClick={() => deleteMenuItem(item.id)}>Delete</button></div>
                    </article>)}
                  </div>
                </> : activeMenuCategory ? <>
                  <div className="menu-category-content-heading">
                    <div><h4>{activeMenuCategory.name}</h4><p>{activeMenuCategory.description || 'Explore this category'} · {activeCategoryItems.length} {activeCategoryItems.length === 1 ? 'item' : 'items'}</p></div>
                    <div className="menu-admin-actions menu-category-actions">
                      <button type="button" onClick={() => { setEditingCategoryId(activeMenuCategory.id); const f = document.querySelectorAll('.menu-admin-form')[0]; f.elements.categoryName.value = activeMenuCategory.name; f.elements.categoryDescription.value = activeMenuCategory.description || ''; f.elements.categoryImageUrl.value = activeMenuCategory.imageUrl || ''; f.elements.categoryOrder.value = activeMenuCategory.displayOrder ?? 0; f.scrollIntoView({behavior:'smooth',block:'center'}); }}>Edit Category</button>
                      <button type="button" className="cancel-button" onClick={() => deleteMenuCategory(activeMenuCategory.id)}>Delete</button>
                    </div>
                  </div>
                  {activeCategoryItems.length === 0 ? <p className="menu-accordion-empty">No food items in this category yet. Add a food item and select this category.</p> : <div className="menu-category-products menu-product-grid">
                    {activeCategoryItems.map(item => <article className="menu-admin-row menu-product-row" key={item.id}>
                      <div className="menu-product-image-wrap">{item.imageUrl ? <img src={item.imageUrl} alt={item.name} loading="lazy" /> : <div className="menu-product-placeholder">SD</div>}</div>
                      <div className="menu-admin-item-info"><div><strong>{item.name}</strong><small>₹{Number(item.price || 0).toFixed(2)} · {item.veg ? 'Veg' : 'Non-veg'} · {item.available ? 'Available' : 'Unavailable'}</small><small>{item.description || 'No description'}</small></div></div>
                      <div className="menu-admin-actions"><button type="button" onClick={() => { setEditingMenuItemId(item.id); const f = document.querySelectorAll('.menu-admin-form')[1]; f.elements.categoryId.value = item.categoryId; f.elements.itemName.value = item.name; f.elements.itemDescription.value = item.description || ''; f.elements.itemPrice.value = item.price; f.elements.imageUrl.value = item.imageUrl || ''; f.elements.itemOrder.value = item.displayOrder ?? 0; f.elements.veg.checked = Boolean(item.veg); f.elements.available.checked = Boolean(item.available); f.scrollIntoView({behavior:'smooth',block:'center'}); }}>Edit</button><button type="button" disabled={menuBusy} onClick={() => toggleMenuItem(item)}>{item.available ? 'Disable' : 'Enable'}</button><button type="button" className="cancel-button" onClick={() => deleteMenuItem(item.id)}>Delete</button></div>
                    </article>)}
                  </div>}
                </> : null}
              </section>
            </>
          )}
        </div>

      </section>
      <section className="owner-section owner-tables-section">
        <div id="tables" className="owner-tables-anchor">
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
                document.querySelector('#table-name').value = '';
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
        </div>
      </section>
        </div>
      </div>
    </main>
  );
}

        


