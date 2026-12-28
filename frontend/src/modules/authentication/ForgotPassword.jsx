import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api/client.js';

export default function ForgotPassword() {
  const restaurantName = localStorage.getItem('restaurant-name') || 'YOUR RESTAURANT';
  useEffect(() => { document.title = restaurantName; }, [restaurantName]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') || '');
    setBusy(true); setError(''); setSent(false);
    try {
      await api('/auth/forgot-password', { email });
      setSent(true);
    } catch (e) {
      setError(e.message || 'Could not process the request. Please try again.');
    } finally { setBusy(false); }
  }

  return (
    <main className="narrow auth-page">
      <section className="auth-card">
        <div className="auth-brand"><div className="auth-brand-icon">{restaurantName.trim().charAt(0).toUpperCase()}</div><div><p className="auth-brand-name">{restaurantName}</p><span className="auth-brand-tagline">ACCOUNT RECOVERY</span></div></div>
        <div className="auth-heading"><span className="auth-eyebrow">SECURE ACCOUNT ACCESS</span><h1>Forgot password?</h1><p>Enter your owner account email. If an eligible account exists, we will send a one-time reset link.</p></div>
        <form className="auth-form" onSubmit={submit}>
          <label>Email address<input name="email" type="email" autoComplete="email" maxLength="160" required placeholder="you@example.com" /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {sent && <p role="status">If an eligible account exists, a password reset link will be sent. Check your inbox.</p>}
          <button className="auth-submit" type="submit" disabled={busy}><span>{busy ? 'Please wait…' : 'Send reset link'}</span></button>
        </form>
        <div className="auth-switch"><Link to="/login">Back to sign in</Link></div>
      </section>
    </main>
  );
}
