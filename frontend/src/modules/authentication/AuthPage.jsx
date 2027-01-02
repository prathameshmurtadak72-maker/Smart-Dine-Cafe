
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
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeCreationOptions(publicKey) {
  // Yubico's toCredentialsCreateJson() already wraps options in { publicKey: ... }.
  // Accept both the wrapped API response and a flattened WebAuthn options object.
  publicKey = publicKey?.publicKey || publicKey;
  if (!publicKey?.challenge || !publicKey?.user?.id) {
    throw new Error('Passkey registration options are incomplete. Please refresh and try again.');
  }
  return {
    ...publicKey,
    challenge: base64UrlToBuffer(publicKey.challenge),
    user: { ...publicKey.user, id: base64UrlToBuffer(publicKey.user.id) },
    excludeCredentials: (publicKey.excludeCredentials || []).map(item => ({ ...item, id: base64UrlToBuffer(item.id) }))
  };
}

function decodeRequestOptions(publicKey) {
  // Yubico's toCredentialsGetJson() already wraps options in { publicKey: ... }.
  publicKey = publicKey?.publicKey || publicKey;
  if (!publicKey?.challenge) {
    throw new Error('Passkey sign-in options are incomplete. Please refresh and try again.');
  }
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

function friendlyAuthError(error, fallback = 'Sign-in could not be completed. Please try again.') {
  const message = String(error?.message || '');
  if (/relying party id|registrable domain suffix|well-known.*webauthn/i.test(message)) {
    return ''; // Keep technical RP-ID configuration details off the customer-facing login page.
  }
  if (/not allowed|security error/i.test(message)) {
    return 'This device or browser could not start secure passkey sign-in. Please try email and password.';
  }
  return message && message.length < 180 ? message : fallback;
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

export default function AuthPage({ register }) {
  const [loginRestaurantName, setLoginRestaurantName] = useState(() => {
    const saved = localStorage.getItem('restaurant-name') || '';
    return ['YOUR RESTAURANT', 'Your Restaurant'].includes(saved) ? '' : saved;
  });
  const restaurantName = loginRestaurantName.trim() || 'YOUR RESTAURANT';
  useEffect(() => { document.title = restaurantName; }, [restaurantName]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const formRef = useRef(null);

  async function setupDeviceBiometric(label) {
    setBusy(true);
    setError('');
    try {
      if (!window.PublicKeyCredential || !navigator.credentials) {
        throw new Error('This browser or device does not support secure biometric sign-in.');
      }
      const values = Object.fromEntries(new FormData(formRef.current));
      if (!String(values.email || '').trim() || !String(values.password || '')) {
        throw new Error('For first-time setup, enter your email and password above to verify your account.');
      }
      const options = await api('/auth/login/passkey/register/options', {
        email: values.email, password: values.password
      });
      const credential = await navigator.credentials.create({
        publicKey: decodeCreationOptions(options.publicKey)
      });
      if (!credential) throw new Error('Biometric setup was cancelled.');
      await api('/auth/login/passkey/register/verify', {
        challengeId: options.challengeId,
        email: values.email,
        password: values.password,
        credential: serializePasskeyCredential(credential)
      });
      window.alert(label + ' setup request completed. Your device will use its available biometric or screen-lock method for future passkey sign-in.');
    } catch (err) {
      setError(friendlyAuthError(err, 'Biometric setup could not be completed.'));
    } finally {
      setBusy(false);
    }
  }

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
      setError(friendlyAuthError(err, 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <style>{`.auth-page {
  box-sizing: border-box;
  width: 100%;
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 18px 12px;
}
.auth-card {
  box-sizing: border-box;
  width: min(100%, 440px);
  max-height: calc(100vh - 36px);
  max-height: calc(100dvh - 36px);
  overflow-y: auto;
  overscroll-behavior: contain;
}
.auth-error { max-width: 100%; padding: 8px 10px; font-size: 11px; line-height: 1.4; overflow-wrap: anywhere; }
@media (max-width: 600px) {
  .auth-page { min-height: 100vh; min-height: 100dvh; align-items: flex-start; padding: 8px 10px; }
  .auth-card {
    width: min(100%, 420px);
    max-height: calc(100vh - 16px);
    max-height: calc(100dvh - 16px);
    padding: 15px 14px;
    border-radius: 16px;
  }
  .auth-brand { gap: 8px; padding-bottom: 9px; }
  .auth-brand-icon { width: 34px; height: 34px; font-size: 18px; }
  .auth-brand-name { font-size: 14px; }
  .auth-brand-tagline { font-size: 8px; }
  .auth-heading { margin: 10px 0 12px; }
  .auth-eyebrow { font-size: 10px; letter-spacing: 2px; }
  .auth-heading h1 { margin: 5px 0; font-size: clamp(22px, 6vw, 26px); line-height: 1.12; }
  .auth-heading p { margin: 5px 0 0; font-size: 12px; line-height: 1.4; }
  .auth-form { gap: 9px; }
  .auth-form label { gap: 5px; font-size: 11px; }
  .auth-form input { min-height: 39px; padding: 8px 10px; font-size: 13px; }
  .auth-page .auth-submit { min-height: 42px; padding: 9px 12px; font-size: 13px; }
  .auth-page .auth-passkey-actions { gap: 7px; margin-top: 0; }
  .auth-page .auth-passkey-actions .auth-faceid-button,
  .auth-page .auth-passkey-actions .auth-fingerprint-button { min-height: 40px; padding: 8px 10px; font-size: 11px; }
  .auth-page .auth-passkey-actions .auth-passkey-register-link { min-height: 32px; padding: 7px 9px; font-size: 10px; }
  .auth-page .auth-passkey-note { display: block; margin: 6px 0 0; font-size: 9px; line-height: 1.35; }
  .auth-page .auth-biometric-instructions { font-size: 10px; }
  .auth-password-wrap { position: relative; display: flex; align-items: center; }
  .auth-password-wrap input { width: 100%; padding-right: 58px !important; }
  .auth-password-toggle { position: absolute; right: 8px; border: 0; background: transparent; color: inherit; font-size: 11px; font-weight: 700; cursor: pointer; }
  .auth-switch { margin-top: 9px; font-size: 10px; }
  .auth-footer { margin-top: 10px; padding-top: 8px; font-size: 9px; }
}
`}</style>>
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

          <label className="auth-password-label">
            Password
            <div className="auth-password-wrap">
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                minLength="8"
                autoComplete={register ? 'new-password' : 'current-password'}
                required
              />
              <button
                className="auth-password-toggle"
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(value => !value)}
              >{showPassword ? 'Hide' : 'Show'}</button>
            </div>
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

          {!register && (
            <div className="auth-passkey-actions">
              <button className="auth-passkey-button auth-faceid-button" type="button" disabled={busy} onClick={async () => {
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
                } catch (err) { setError(friendlyAuthError(err, 'Face ID sign-in failed.')); }
                finally { setBusy(false); }
              }}>◉ Sign in with Face ID</button>

              <button className="auth-passkey-setup auth-fingerprint-button" type="button" disabled={busy} onClick={async () => {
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
                } catch (err) { setError(friendlyAuthError(err, 'Fingerprint sign-in failed.')); }
                finally { setBusy(false); }
              }}>▦ Sign in with Fingerprint</button>

              <p className="auth-passkey-note auth-biometric-instructions">First-time setup: enter your email and password, then choose a setup button. After setup, use biometric sign-in without typing your password.</p>
              <button className="auth-passkey-register-link auth-biometric-setup auth-face-setup" type="button" disabled={busy} onClick={() => setupDeviceBiometric('Face unlock')}>＋ Set up Face Unlock</button>
              <button className="auth-passkey-register-link auth-biometric-setup auth-fingerprint-setup" type="button" disabled={busy} onClick={() => setupDeviceBiometric('Fingerprint')}>＋ Set up Fingerprint Unlock</button>
              <p className="auth-passkey-note">Both setup buttons use your device's secure platform authenticator. Your phone chooses the supported method; a website cannot force Face Unlock instead of fingerprint. The browser may call this a passkey.</p>
            </div>
          )}}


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
    </>
  );
}
