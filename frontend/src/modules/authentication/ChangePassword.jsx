import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../../services/api/client.js';
import { useRestaurantBranding } from '../../hooks/useRestaurantBranding.js';

export default function ChangePassword() {
  const restaurantName = useRestaurantBranding();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get('currentPassword') || '');
    const newPassword = String(data.get('newPassword') || '');
    const confirmPassword = String(data.get('confirmPassword') || '');
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await api('/account/password', { currentPassword, newPassword }, 'PUT');
      setMessage(result.message || 'Password updated successfully. Please sign in again.');
      form.reset();
      window.setTimeout(() => {
        sessionStorage.clear();
        location.assign('/login');
      }, 1200);
    } catch (e) { setError(e.message || 'Could not update password.'); }
    finally { setBusy(false); }
  }

  if (!sessionStorage.getItem('token')) return <Navigate to="/login" replace />;

  return (
    <main className="owner-dashboard change-password-page">
      <header className="owner-header">
        <div><h1>Change Password</h1><p>Keep your {restaurantName} account secure.</p></div>
        <Link to="/owner" className="owner-kitchen-link">Back to Dashboard</Link>
      </header>
      <section className="owner-section change-password-section">
        <form className="change-password-form" onSubmit={submit}>
          <label>Current password
            <input name="currentPassword" type="password" autoComplete="current-password" required />
          </label>
          <label>New password
            <input name="newPassword" type="password" minLength="8" maxLength="72" autoComplete="new-password" required />
          </label>
          <label>Confirm new password
            <input name="confirmPassword" type="password" minLength="8" maxLength="72" autoComplete="new-password" required />
          </label>
          <button type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update Password'}</button>
        </form>
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </section>
    </main>
  );
}
