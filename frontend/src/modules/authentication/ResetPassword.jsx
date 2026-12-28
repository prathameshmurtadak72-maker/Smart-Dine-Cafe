import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../services/api/client.js';

export default function ResetPassword() {
  const restaurantName = localStorage.getItem('restaurant-name') || 'YOUR RESTAURANT';
  useEffect(() => { document.title = restaurantName; }, [restaurantName]);
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const newPassword = String(data.get('newPassword') || '');
    const confirmPassword = String(data.get('confirmPassword') || '');
    if (newPassword !== confirmPassword) { setError('Passwords do not match.'); return; }
    setBusy(true); setError('');
    try {
      await api('/auth/reset-password', { token, newPassword });
      setDone(true);
      event.currentTarget.reset();
    } catch (e) { setError(e.message || 'Reset link is invalid or expired. Request a new link.'); }
    finally { setBusy(false); }
  }

  return (
    <main className="narrow auth-page">
      <section className="auth-card">
        <div className="auth-brand"><div className="auth-brand-icon">{restaurantName.trim().charAt(0).toUpperCase()}</div><div><p className="auth-brand-name">{restaurantName}</p><span className="auth-brand-tagline">ACCOUNT RECOVERY</span></div></div>
        <div className="auth-heading"><span className="auth-eyebrow">ONE-TIME RESET LINK</span><h1>Set a new password</h1><p>Choose a strong password. This link can only be used once and expires after 15 minutes.</p></div>
        {!token ? <p className="auth-error" role="alert">Reset token is missing. Request a new reset link.</p> : done ? <p role="status">Password changed successfully. All previous sessions have been revoked.</p> : (
          <form className="auth-form" onSubmit={submit}>
            <label>New password<input name="newPassword" type="password" minLength="10" maxLength="72" autoComplete="new-password" required /></label>
            <label>Confirm new password<input name="confirmPassword" type="password" minLength="10" maxLength="72" autoComplete="new-password" required /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" type="submit" disabled={busy}><span>{busy ? 'Updating…' : 'Reset password'}</span></button>
          </form>
        )}
        <div className="auth-switch"><Link to="/login">Back to sign in</Link></div>
      </section>
    </main>
  );
}
