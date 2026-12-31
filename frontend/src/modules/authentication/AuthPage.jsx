
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api/client.js';


function base64UrlToBuffer(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - base64.length % 4) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0)).buffer;
}

function bufferToBase64Url(value) {
  const bytes = new Uint8Array(value);
  let binary = '';
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/g, '');
}

function decodeCreationOptions(publicKey) {
  return {
    ...publicKey,
    challenge: base64UrlToBuffer(publicKey.challenge),
    user: { ...publicKey.user, id: base64UrlToBuffer(publicKey.user.id) },
    excludeCredentials: (publicKey.excludeCredentials || []).map(item => ({ ...item, id: base64UrlToBuffer(item.id) }))
  };
}

function decodeRequestOptions(publicKey) {
  return {
    ...publicKey,
    challenge: base64UrlToBuffer(publicKey.challenge),
    allowCredentials: (publicKey.allowCredentials || []).map(item => ({ ...item, id: base64UrlToBuffer(item.id) }))
  };
}

function serializePasskeyCredential(credential) {
  const response = credential.response;
  const encodedResponse = response.attestationObject
    ? {
        attestationObject: bufferToBase64Url(response.attestationObject),
        clientDataJSON: bufferToBase64Url(response.clientDataJSON),
        transports: typeof response.getTransports === 'function' ? response.getTransports() : []
      }
    : {
        authenticatorData: bufferToBase64Url(response.authenticatorData),
        clientDataJSON: bufferToBase64Url(response.clientDataJSON),
        signature: bufferToBase64Url(response.signature),
        userHandle: response.userHandle ? bufferToBase64Url(response.userHandle) : null
      };
  return {
    id: credential.id,
    rawId: bufferToBase64Url(credential.rawId),
    type: credential.type,
    response: encodedResponse,
    clientExtensionResults: credential.getClientExtensionResults()
  };
}

function finishLoginWithToken(accessToken) {
  if (!accessToken) throw new Error('Access token was not received.');
  sessionStorage.setItem('token', accessToken);
  const payload = accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const claims = JSON.parse(decodeURIComponent(Array.from(atob(payload), char =>
    '%' + char.charCodeAt(0).toString(16).padStart(2, '0')).join('')));
  window.location.assign(claims.role === 'KITCHEN' ? '/kitchen' :
    ['MANAGER', 'WAITER', 'CASHIER'].includes(claims.role) ? '/staff-portal' : '/owner');
}
\nexport default function AuthPage({ register }) {
  const [loginRestaurantName, setLoginRestaurantName] = useState(() => {
    const saved = localStorage.getItem('restaurant-name') || '';
    return ['YOUR RESTAURANT', 'Your Restaurant'].includes(saved) ? '' : saved;
  });
  const restaurantName = loginRestaurantName.trim() || 'YOUR RESTAURANT';
  useEffect(() => { document.title = restaurantName; }, [restaurantName]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const formRef = useRef(null);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      const formData = new FormData(e.currentTarget);
      const body = Object.fromEntries(formData);
      const enteredRestaurantName = String(body.restaurantDisplayName || '').trim();
      delete body.restaurantDisplayName;

      const data = await api(
        register ? '/auth/register' : '/auth/login',
        body
      );

      if (!data?.accessToken) {
        throw new Error('Access token was not received.');
      }

      sessionStorage.setItem('token', data.accessToken);
      if (!register && enteredRestaurantName) {
        localStorage.setItem('restaurant-name', enteredRestaurantName);
      }
      const payload = data.accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const claims = JSON.parse(decodeURIComponent(Array.from(atob(payload), c =>
        '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')));
      window.location.assign(claims.role === 'KITCHEN' ? '/kitchen' : ['MANAGER', 'WAITER', 'CASHIER'].includes(claims.role) ? '/staff-portal' : '/owner');

    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="narrow auth-page">
      <div className="auth-decoration auth-decoration-one" />
      <div className="auth-decoration auth-decoration-two" />

      <section className="auth-card">
        <div className="auth-brand">
          <div className="auth-brand-icon">{restaurantName.trim().charAt(0).toUpperCase()}</div>
          <div>
            <p className="auth-brand-name">{restaurantName}</p>
            <span className="auth-brand-tagline">
              THE ART OF DINING
            </span>
          </div>
        </div>

        <div className="auth-heading">
          <span className="auth-eyebrow">
            {register ? 'JOIN OUR EXPERIENCE' : 'WELCOME BACK'}
          </span>

          <h1>
            {register ? 'Create your account' : 'Welcome back.'}
          </h1>

          <p>
            {register
              ? 'Bring your restaurant experience to the next level.'
              : 'Sign in to manage your restaurant with elegance.'}
          </p>
        </div>

        <form ref={formRef} className="auth-form" onSubmit={submit}>
          {!register && (
            <label>
              Restaurant / Cafe name
              <input
                name="restaurantDisplayName"
                type="text"
                placeholder="Enter your restaurant name"
                value={loginRestaurantName}
                onChange={event => setLoginRestaurantName(event.target.value)}
                autoComplete="organization"
                required
              />
            </label>
          )}

          {register && (
            <label>
              Restaurant name
              <input
                name="restaurantName"
                type="text"
                placeholder="Enter your restaurant name"
                autoComplete="organization"
                required
              />
            </label>
          )}

          <label>
            Email address
            <input
              name="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </label>

          <label>
            Password
            <input
              name="password"
              type="password"
              placeholder="Enter your password"
              minLength="8"
              autoComplete={register ? 'new-password' : 'current-password'}
              required
            />
          </label>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button className="auth-submit" type="submit" disabled={busy}>
            <span>
              {busy
                ? 'Please wait...'
                : register
                  ? 'Create your account'
                  : 'Sign in to dashboard'}
            </span>
            {!busy && <span className="auth-button-arrow">→</span>}
          </button>

          {!register && !otpChallenge && (
            <button className="auth-otp-option" type="button" disabled={busy} onClick={async () => {
              setBusy(true); setError('');
              try {
                const values = Object.fromEntries(new FormData(formRef.current));
                const result = await api('/auth/login/request-otp', { email: values.email, password: values.password });
                setOtpChallenge(result.challengeId);
              } catch (err) { setError(err.message || 'Could not send verification code.'); }
              finally { setBusy(false); }
            }}>✉ Sign in with email OTP</button>
          )}
          {!register && otpChallenge && (
            <div className="auth-otp-panel">
              <p>We sent a 6-digit verification code to your registered email.</p>
              <label>Email verification code
                <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                  value={otpCode} onChange={event => setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code" required />
              </label>
              <button className="auth-submit" type="button" disabled={busy || otpCode.length !== 6} onClick={async () => {
                setBusy(true); setError('');
                try {
                  const data = await api('/auth/login/verify-otp', { challengeId: otpChallenge, code: otpCode });
                  if (!data?.accessToken) throw new Error('Access token was not received.');
                  sessionStorage.setItem('token', data.accessToken);
                  const payload = data.accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
                  const claims = JSON.parse(decodeURIComponent(Array.from(atob(payload), c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')));
                  window.location.assign(claims.role === 'KITCHEN' ? '/kitchen' : ['MANAGER', 'WAITER', 'CASHIER'].includes(claims.role) ? '/staff-portal' : '/owner');
                } catch (err) { setError(err.message || 'Verification failed.'); }
                finally { setBusy(false); }
              }}>Verify code and sign in</button>
              <button className="auth-otp-back" type="button" onClick={() => { setOtpChallenge(''); setOtpCode(''); }}>Back to password login</button>
            </div>
          )}
          {!register && (
            <div className="auth-passkey-actions">
              <button className="auth-passkey-button" type="button" disabled={busy} onClick={async () => {
                setBusy(true); setError('');
                try {
                  if (!window.PublicKeyCredential || !navigator.credentials) {
                    throw new Error('Passkeys are not supported by this browser or device.');
                  }
                  const values = Object.fromEntries(new FormData(formRef.current));
                  if (!String(values.email || '').trim()) throw new Error('Enter your email address first.');
                  const options = await api('/auth/login/passkey/assertion/options', { email: values.email });
                  const credential = await navigator.credentials.get({ publicKey: decodeRequestOptions(options.publicKey) });
                  const result = await api('/auth/login/passkey/assertion/verify', {
                    challengeId: options.challengeId,
                    credential: serializePasskeyCredential(credential)
                  });
                  finishLoginWithToken(result.accessToken);
                } catch (err) { setError(err.message || 'Passkey sign-in failed.'); }
                finally { setBusy(false); }
              }}>◉ Sign in with Face ID / Fingerprint</button>

              <button className="auth-passkey-setup" type="button" disabled={busy} onClick={async () => {
                setBusy(true); setError('');
                try {
                  if (!window.PublicKeyCredential || !navigator.credentials) {
                    throw new Error('Passkeys are not supported by this browser or device.');
                  }
                  const values = Object.fromEntries(new FormData(formRef.current));
                  if (!String(values.email || '').trim() || !String(values.password || '')) {
                    throw new Error('Enter your email and password to securely add a passkey.');
                  }
                  const options = await api('/auth/login/passkey/register/options', {
                    email: values.email, password: values.password
                  });
                  const credential = await navigator.credentials.create({
                    publicKey: decodeCreationOptions(options.publicKey)
                  });
                  if (!credential) throw new Error('Passkey setup was cancelled.');
                  await api('/auth/login/passkey/register/verify', {
                    challengeId: options.challengeId,
                    email: values.email,
                    password: values.password,
                    credential: serializePasskeyCredential(credential)
                  });
                  setError('');
                  window.alert('Passkey successfully added to this device. You can now sign in with it.');
                } catch (err) { setError(err.message || 'Could not add a passkey.'); }
                finally { setBusy(false); }
              }}>＋ Set up Face ID / Fingerprint on this device</button>
              <p className="auth-passkey-note">Secure passkey sign-in. Your device may verify with Face ID, fingerprint or its screen lock.</p>
            </div>
          )}


        </form>

        {!register && (
          <div className="auth-switch">
            <Link to="/forgot-password">Forgot password?</Link>
          </div>
        )}

        <div className="auth-switch">
          {register
            ? 'Already have an account?'
            : "Don't have an account?"}

          <Link to={register ? '/login' : '/register'}>
            {register ? 'Sign in' : 'Create account'}
          </Link>
        </div>

        <div className="auth-footer">
          <span>✦</span>
          Crafted for exceptional dining experiences
        </div>
      </section>
    </main>
  );
}
