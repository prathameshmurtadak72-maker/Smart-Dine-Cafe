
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

function FaceScanGraphic() {
  return (
    <svg className="auth-bio-graphic auth-face-graphic" viewBox="0 0 160 160" aria-hidden="true">
      <defs>
        <radialGradient id="faceGlow"><stop stopColor="#d9b66f" stopOpacity=".34"/><stop offset="1" stopColor="#21180d" stopOpacity="0"/></radialGradient>
        <clipPath id="faceClip"><path d="M80 12 C43 12 27 39 30 78 L38 111 Q48 145 80 151 Q112 145 122 111 L130 78 C133 39 117 12 80 12Z"/></clipPath>
      </defs>
      <circle cx="80" cy="80" r="75" fill="url(#faceGlow)"/>
      <g clipPath="url(#faceClip)" fill="none" stroke="#e8c77e" strokeWidth="1" opacity=".8">
        <path d="M30 43 Q80 20 130 43 M27 62 Q80 40 133 62 M28 83 Q80 62 132 83 M34 105 Q80 85 126 105 M45 127 Q80 112 115 127"/>
        <path d="M45 14 Q28 78 57 149 M62 10 Q47 80 68 153 M80 8 V154 M98 10 Q113 80 92 153 M115 14 Q132 78 103 149"/>
        <path d="M31 55 L58 36 80 49 102 36 129 55 M30 82 L54 66 80 78 106 66 130 82 M38 111 L61 96 80 106 99 96 122 111 M48 132 L70 119 90 119 112 132"/>
        <path d="M45 73 Q57 60 70 73 M90 73 Q103 60 115 73 M67 91 Q80 99 93 91 M62 119 Q80 130 98 119"/>
      </g>
      <path d="M80 12 C43 12 27 39 30 78 L38 111 Q48 145 80 151 Q112 145 122 111 L130 78 C133 39 117 12 80 12Z" fill="none" stroke="#f1d28b" strokeWidth="2"/>
      <g fill="#fff0bd"><circle cx="55" cy="72" r="2.6"/><circle cx="105" cy="72" r="2.6"/><circle cx="80" cy="91" r="2"/><circle cx="63" cy="119" r="1.8"/><circle cx="97" cy="119" r="1.8"/></g>
      <path className="auth-scan-line auth-face-scan" d="M22 78 H138"/>
      <path d="M8 25 V8 H34 M126 8 H152 V34 M8 135 V152 H34 M126 152 H152 V126" fill="none" stroke="#d6ad5f" strokeWidth="2"/>
    </svg>
  );
}

function FingerprintScanGraphic() {
  return (
    <svg className="auth-bio-graphic auth-fingerprint-graphic" viewBox="0 0 160 160" aria-hidden="true">
      <defs><radialGradient id="fingerGlow"><stop stopColor="#d9b66f" stopOpacity=".22"/><stop offset="1" stopColor="#21180d" stopOpacity="0"/></radialGradient></defs>
      <rect x="4" y="4" width="152" height="152" rx="27" fill="url(#fingerGlow)" stroke="#087a43" strokeOpacity=".45"/>
      <g fill="none" stroke="#f0d18a" strokeWidth="4" strokeLinecap="round">
        <path d="M35 67 C43 39 62 24 81 24 C101 24 120 40 127 64"/>
        <path d="M27 82 C31 48 55 34 80 34 C106 34 129 52 133 81"/>
        <path d="M30 99 C30 64 49 46 80 46 C111 46 130 66 130 94"/>
        <path d="M42 120 C36 85 51 58 80 58 C107 58 120 78 119 101"/>
        <path d="M55 135 C44 107 47 72 80 70 C105 69 111 88 108 109"/>
        <path d="M70 140 C58 119 58 88 80 83 C97 81 101 96 98 116"/>
        <path d="M84 137 C72 123 70 105 80 98 C88 94 91 105 88 119"/>
      </g>
      <path className="auth-scan-line auth-fingerprint-scan" d="M5 80 H155"/>
      <circle className="auth-scan-pulse" cx="80" cy="80" r="57" fill="none" stroke="#fff0bd" strokeOpacity=".35" strokeWidth="1.5"/>
    </svg>
  );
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
  const [showBiometricSetup, setShowBiometricSetup] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);
  const formRef = useRef(null);
  const cursorCanvasRef = useRef(null);

  // Login-only pointer trail. The canvas is absent on registration and every other route.
  useEffect(() => {
    if (register) return undefined;
    const canvas = cursorCanvasRef.current;
    const page = canvas?.closest('.auth-page');
    const context = canvas?.getContext('2d');
    if (!canvas || !page || !context) return undefined;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let frame = 0;
    let active = true;
    let lastTime = 0;
    const trail = [];
    const particles = [];
    const maxTrail = reducedMotion ? 16 : 34;
    const maxParticles = reducedMotion ? 14 : 64;

    const resize = () => {
      const bounds = page.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = event => {
      if (event.pointerType === 'touch') return;
      const x = event.clientX;
      const y = event.clientY;
      trail.push({ x, y, life: 1 });
      if (trail.length > maxTrail) trail.shift();
      if (Math.random() > .58 && particles.length < maxParticles) {
        particles.push({
          x: x + (Math.random() - .5) * 12,
          y: y + (Math.random() - .5) * 12,
          vx: (Math.random() - .5) * .7,
          vy: (Math.random() - .5) * .7,
          life: 1,
          radius: 2 + Math.random() * 2.6
        });
      }
    };

    const draw = time => {
      if (!active) return;
      const delta = Math.min(32, time - (lastTime || time));
      lastTime = time;
      context.clearRect(0, 0, width, height);

      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].life -= delta / 560;
        if (trail[i].life <= 0) trail.splice(i, 1);
      }

      if (trail.length > 1) {
        context.save();
        context.lineCap = 'round';
        context.lineJoin = 'round';
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1];
          const b = trail[i];
          const alpha = Math.max(0, Math.min(a.life, b.life));
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.lineTo(b.x, b.y);
          context.strokeStyle = 'rgba(226,194,119,' + (alpha * .48) + ')';
          context.lineWidth = 7 * alpha + 1.8;
          context.shadowBlur = 23 * alpha;
          context.shadowColor = i % 3 === 0 ? '#19c889' : '#e8c77e';
          context.stroke();
        }
        context.restore();
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];
        particle.x += particle.vx * (delta / 16);
        particle.y += particle.vy * (delta / 16);
        particle.life -= delta / 760;
        if (particle.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius * particle.life, 0, Math.PI * 2);
        context.fillStyle = i % 2 ? 'rgba(30,220,151,' + particle.life + ')' : 'rgba(255,218,145,' + particle.life + ')';
        context.shadowBlur = 10 * particle.life;
        context.shadowColor = i % 2 ? '#20d99a' : '#f3d28c';
        context.fill();
      }

      frame = window.requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    frame = window.requestAnimationFrame(draw);

    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      context.clearRect(0, 0, width, height);
      trail.length = 0;
      particles.length = 0;
    };
  }, [register]);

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
      const destination = claims.role === 'KITCHEN' ? '/kitchen' : ['MANAGER', 'WAITER', 'CASHIER'].includes(claims.role) ? '/staff-portal' : '/owner';
      setLoginSuccess(true);
      await new Promise(resolve => window.setTimeout(resolve, 850));
      window.location.assign(destination);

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
.auth-brand {
  justify-content: center;
  text-align: center;
}
.auth-brand > div { text-align: center; }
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
  .auth-brand-name { font-size: 20px; letter-spacing: 1.5px; }
  .auth-brand-tagline { font-size: 8px; }
  .auth-heading { margin: 10px 0 12px; text-align: center; }
  .auth-form label { text-align: center; align-items: center; }
  .auth-form label > input,
  .auth-form label .auth-password-wrap { text-align: center; }
  .auth-form label input::placeholder { text-align: center; }
  .auth-form label input { transition: border-color .3s ease, box-shadow .3s ease, transform .3s ease; }
  .auth-form label input:focus { transform: translateY(-1px); box-shadow: 0 0 0 3px rgba(218,190,133,.13), 0 0 16px rgba(218,190,133,.12); }
  .auth-heading h1 { animation: authWelcomeIn .75s cubic-bezier(.2,.75,.25,1) both; }
  .auth-heading p { animation: authWelcomeIn .9s .12s ease both; }
  .auth-form label { animation: authWelcomeIn .65s ease both; }
  .auth-form label:nth-of-type(2) { animation-delay: .08s; }
  .auth-form label:nth-of-type(3) { animation-delay: .16s; }
  @keyframes authWelcomeIn { from { opacity: 0; transform: translateY(9px); } to { opacity: 1; transform: translateY(0); } }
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
  .auth-page .auth-biometric-setup-choices {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding: 9px 8px;
  border: 1px solid rgba(225, 199, 143, .2);
  border-radius: 11px;
  background: rgba(255,255,255,.035);
}
.auth-page .auth-biometric-setup-choices span {
  flex-basis: 100%;
  color: rgba(247,232,198,.82);
  font-size: 10px;
  text-align: center;
}
.auth-page .auth-passkey-actions .auth-passkey-register-link { min-height: 32px; padding: 7px 9px; font-size: 10px; }
  .auth-page .auth-passkey-note { display: block; margin: 6px 0 0; font-size: 9px; line-height: 1.35; }
  .auth-page .auth-biometric-instructions { font-size: 10px; }
  .auth-password-wrap { position: relative; display: flex; align-items: center; width: 100%; }
  .auth-password-wrap input { width: 100%; padding-right: 64px !important; }
  .auth-switch { margin-top: 9px; font-size: 10px; }
  .auth-footer { margin-top: 10px; padding-top: 8px; font-size: 9px; }

.auth-page .auth-bio-graphic { display:block; width:100%; max-width:78px; height:auto; overflow:visible; }
.auth-page .auth-faceid-button { background:linear-gradient(145deg,#03182d,#020914 75%); border:1px solid rgba(20,173,255,.75); box-shadow:0 0 18px rgba(0,151,255,.2),inset 0 0 20px rgba(0,105,210,.12); }
.auth-page .auth-fingerprint-button { background:linear-gradient(145deg,#031c14,#020d0a 75%); border:1px solid rgba(26,225,112,.65); box-shadow:0 0 18px rgba(0,220,105,.16),inset 0 0 20px rgba(0,150,75,.1); }
.auth-page .auth-faceid-button:hover { box-shadow:0 0 24px rgba(0,175,255,.4),inset 0 0 22px rgba(0,105,210,.16); }
.auth-page .auth-fingerprint-button:hover { box-shadow:0 0 24px rgba(0,230,110,.34),inset 0 0 22px rgba(0,150,75,.16); }
.auth-page .auth-scan-line { stroke-width:2.8; stroke-linecap:round; stroke-dasharray:22 138; animation:authBiometricSweep 2.2s ease-in-out infinite; }
.auth-page .auth-face-scan { stroke:#39d8ff; filter:drop-shadow(0 0 5px #00aaff); }
.auth-page .auth-fingerprint-scan { stroke:#42ff98; filter:drop-shadow(0 0 5px #00f078); animation-duration:1.8s; }
.auth-page .auth-scan-pulse { transform-origin:80px 80px; animation:authBioPulse 2.4s ease-in-out infinite; }
@keyframes authBiometricSweep { 0%,100% { transform:translateY(-43px); opacity:.15; } 50% { transform:translateY(43px); opacity:1; } }
@keyframes authBioPulse { 0%,100% { transform:scale(.92); opacity:.3; } 50% { transform:scale(1.05); opacity:.85; } }
@media (max-width:600px) { .auth-page .auth-bio-graphic { max-width:60px; } .auth-page .auth-faceid-button,.auth-page .auth-fingerprint-button { min-height:76px; padding:6px; } }
@media (prefers-reduced-motion:reduce) { .auth-page .auth-scan-line,.auth-page .auth-scan-pulse { animation:none; } }

}
/* Login-only gold and emerald cursor trail; never shown on registration or app pages */
.auth-page .auth-cursor-trail {
  position: fixed;
  inset: 0;
  z-index: 3;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.auth-page > .auth-decoration { position: absolute; z-index: 0; pointer-events: none; }
.auth-page > .auth-card { position: relative; z-index: 2; }

/* Reference-inspired charcoal glass and champagne-gold login treatment */
.auth-page {
  background:
    radial-gradient(ellipse at 50% 8%, rgba(205,160,82,.20), transparent 42%),
    linear-gradient(115deg, rgba(12,10,7,.62), rgba(8,9,8,.76)),
    url('/images/log%20in%20back%20image%20.png') center / cover no-repeat,
    #17130d;
}
.auth-card {
  width: min(100%, 440px);
  padding: 30px 28px 24px;
  border: 1px solid rgba(226,199,143,.68);
  border-radius: 23px;
  background:
    radial-gradient(circle at 78% 20%, rgba(205,158,79,.13), transparent 31%),
    linear-gradient(145deg, rgba(29,28,24,.88), rgba(13,17,15,.91));
  box-shadow: 0 25px 75px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,245,215,.12), inset 0 0 36px rgba(219,184,111,.055);
  backdrop-filter: blur(22px) saturate(115%);
}
.auth-brand { justify-content:center; gap:11px; padding-bottom:18px; border-bottom-color:rgba(226,199,143,.28); }
.auth-brand-icon {
  width:39px; height:39px; border-radius:11px;
  border-color:rgba(226,199,143,.48);
  background:linear-gradient(145deg,rgba(255,255,255,.13),rgba(255,255,255,.035));
  color:#f0d18a; font-size:22px;
}
.auth-brand-name { color:#e8ca89; font-size:25px; letter-spacing:1px; }
.auth-heading { margin:20px 0 17px; text-align:center; }
.auth-heading h1 { margin:0; color:#fffaf0; font-size:clamp(25px,4vw,31px); }
.auth-form { gap:12px; }
.auth-form label { gap:6px; color:rgba(255,245,220,.72); font-size:11px; font-weight:500; }
.auth-form input {
  min-height:43px; border-color:rgba(220,203,165,.24); border-radius:9px;
  background:rgba(255,255,255,.095); color:#fffaf0; text-align:left;
  box-shadow:inset 0 1px 2px rgba(0,0,0,.15);
}
.auth-form input:focus { border-color:rgba(231,199,126,.8); box-shadow:0 0 0 3px rgba(231,199,126,.12),0 0 18px rgba(218,177,91,.1); }
.auth-form input::placeholder { color:rgba(255,250,240,.48); text-align:left; }
.auth-page .auth-submit {
  min-height:45px; margin-top:4px; border-radius:10px;
  background:linear-gradient(105deg,#d4ad62,#f1d58e 52%,#c99a4d);
  color:#2c2111; box-shadow:0 8px 22px rgba(183,137,55,.25),inset 0 1px 0 rgba(255,255,255,.42);
}
.auth-page .auth-submit:hover { background:linear-gradient(105deg,#e5c77f,#f6e3ad); color:#21180d; }
.auth-button-arrow { color:#5b421b; }
.auth-page .auth-passkey-actions {
  display:grid; grid-template-columns:repeat(2,minmax(0,1fr));
  align-items:center; gap:10px; margin-top:1px;
}
.auth-page .auth-passkey-actions .auth-faceid-button,
.auth-page .auth-passkey-actions .auth-fingerprint-button {
  display:grid; place-items:center; width:100%; min-height:92px;
  padding:9px; border:1px solid rgba(226,199,143,.32); border-radius:15px;
  background:linear-gradient(145deg,rgba(255,255,255,.09),rgba(255,255,255,.025));
  box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 8px 20px rgba(0,0,0,.16);
}
.auth-page .auth-passkey-actions .auth-faceid-button:hover,
.auth-page .auth-passkey-actions .auth-fingerprint-button:hover {
  border-color:rgba(239,208,142,.78); background:rgba(224,190,119,.09);
  box-shadow:0 0 22px rgba(218,177,91,.14);
}
.auth-page .auth-bio-graphic { width:100%; max-width:100px; height:auto; }
.auth-page .auth-passkey-register-link { grid-column:1 / -1; margin:0 auto; }
.auth-switch { margin-top:11px; font-size:11px; }
.auth-switch a { color:#e8ca89; }
.auth-footer { margin-top:15px; padding-top:11px; border-top-color:rgba(226,199,143,.2); font-size:9px; }
@media (max-width:600px) {
  .auth-page { align-items:center; padding:8px 10px; }
  .auth-card { width:min(100%,420px); padding:18px 15px 15px; border-radius:18px; }
  .auth-brand { padding-bottom:11px; }
  .auth-brand-icon { width:33px; height:33px; font-size:18px; }
  .auth-brand-name { font-size:21px; }
  .auth-heading { margin:13px 0 12px; }
  .auth-heading h1 { font-size:25px; }
  .auth-form { gap:9px; }
  .auth-form input { min-height:39px; }
  .auth-page .auth-passkey-actions { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin-top:0; }
  .auth-page .auth-passkey-actions .auth-faceid-button,
  .auth-page .auth-passkey-actions .auth-fingerprint-button { min-height:76px; padding:6px; }
  .auth-page .auth-bio-graphic { max-width:78px; }
  .auth-page .auth-passkey-register-link { grid-column:1 / -1; }
  .auth-switch { margin-top:8px; }
  .auth-footer { margin-top:11px; padding-top:8px; }
}

/* IG Cafe motion system: staged entrance, gold focus, biometric scan and CTA feedback */
.auth-page .auth-card {
  animation: cafeCardEnter .85s cubic-bezier(.18,.78,.24,1) both;
  transform-origin: 50% 55%;
}
.auth-page .auth-brand {
  animation: cafeBrandDrop .72s .12s cubic-bezier(.2,.8,.25,1) both;
}
.auth-page .auth-brand-icon {
  animation: cafeLogoGlow 3.2s 1s ease-in-out infinite;
}
.auth-page .auth-heading {
  animation: cafeFadeRise .7s .22s ease both;
}
.auth-page .auth-form > label:nth-of-type(1) { animation: cafeFadeRise .55s .30s ease both; }
.auth-page .auth-form > label:nth-of-type(2) { animation: cafeFadeRise .55s .40s ease both; }
.auth-page .auth-form > label:nth-of-type(3) { animation: cafeFadeRise .55s .50s ease both; }
.auth-page .auth-submit {
  position:relative;
  overflow:hidden;
  animation: cafeFadeRise .6s .60s ease both;
  transition:transform .2s cubic-bezier(.2,.8,.2,1), box-shadow .25s ease, filter .25s ease;
}
.auth-page .auth-submit::before {
  content:"";
  position:absolute;
  top:-80%; left:-45%;
  width:32%; height:260%;
  transform:translateX(-180%) rotate(22deg);
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);
  animation:cafeGoldSweep 4.2s 1.4s ease-in-out infinite;
  pointer-events:none;
}
.auth-page .auth-submit:hover { transform:translateY(-2px); filter:brightness(1.06); box-shadow:0 12px 28px rgba(209,169,91,.32),inset 0 1px 0 rgba(255,255,255,.5); }
.auth-page .auth-submit:active { transform:scale(.97); }
.auth-page .auth-passkey-actions { animation:cafeFadeRise .65s .72s ease both; }
.auth-page .auth-passkey-actions .auth-faceid-button,
.auth-page .auth-passkey-actions .auth-fingerprint-button {
  position:relative;
  overflow:hidden;
  transition:transform .22s ease,border-color .25s ease,box-shadow .25s ease,background .25s ease;
}
.auth-page .auth-passkey-actions .auth-faceid-button::after,
.auth-page .auth-passkey-actions .auth-fingerprint-button::after {
  content:"";
  position:absolute; inset:8px;
  border-radius:12px;
  border:1px solid rgba(240,209,138,.0);
  animation:cafeBioRing 2.8s ease-in-out infinite;
  pointer-events:none;
}
.auth-page .auth-passkey-actions .auth-fingerprint-button::after { animation-delay:1.1s; }
.auth-page .auth-passkey-actions .auth-faceid-button:hover,
.auth-page .auth-passkey-actions .auth-fingerprint-button:hover { transform:translateY(-3px); }
.auth-page .auth-bio-graphic { filter:drop-shadow(0 0 5px rgba(230,190,105,.16)); }
.auth-page .auth-faceid-button .auth-scan-line { stroke:#ffe2a0; filter:drop-shadow(0 0 7px #d9b66f); animation-duration:2.5s; }
.auth-page .auth-fingerprint-button .auth-scan-line { stroke:#ffe2a0; filter:drop-shadow(0 0 7px #d9b66f); animation-duration:2.1s; }
.auth-page .auth-faceid-button .auth-scan-pulse,
.auth-page .auth-fingerprint-button .auth-scan-pulse { stroke:#f0d18a; animation:cafeBioPulse 2.3s ease-in-out infinite; }
.auth-page .auth-passkey-register-link { transition:transform .2s ease,background .2s ease,border-color .2s ease; }
.auth-page .auth-passkey-register-link:active { transform:scale(.96); }
.auth-page .auth-switch,
.auth-page .auth-footer { animation:cafeFadeRise .55s .82s ease both; }
.auth-page .auth-form input { transition:border-color .25s ease,box-shadow .25s ease,background .25s ease,transform .2s ease; }
.auth-page .auth-form input:focus { border-color:rgba(239,207,137,.9); background:rgba(255,255,255,.12); box-shadow:0 0 0 3px rgba(223,184,103,.12),0 0 19px rgba(223,184,103,.16); }
@keyframes cafeCardEnter { from { opacity:0; transform:translateY(22px) scale(.975); filter:blur(5px); } to { opacity:1; transform:translateY(0) scale(1); filter:blur(0); } }
@keyframes cafeBrandDrop { from { opacity:0; transform:translateY(-13px); } to { opacity:1; transform:translateY(0); } }
@keyframes cafeFadeRise { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
@keyframes cafeLogoGlow { 0%,100% { box-shadow:0 0 0 rgba(223,184,103,0); } 50% { box-shadow:0 0 20px rgba(223,184,103,.22); } }
@keyframes cafeGoldSweep { 0%,62%,100% { transform:translateX(-180%) rotate(22deg); } 78% { transform:translateX(520%) rotate(22deg); } }
@keyframes cafeBioRing { 0%,100% { border-color:rgba(240,209,138,.04); box-shadow:0 0 0 rgba(223,184,103,0); } 50% { border-color:rgba(240,209,138,.28); box-shadow:0 0 16px rgba(223,184,103,.12); } }
@keyframes cafeBioPulse { 0%,100% { transform:scale(.92); opacity:.28; } 50% { transform:scale(1.05); opacity:.9; } }
@media (prefers-reduced-motion: reduce) {
  .auth-page .auth-card,.auth-page .auth-brand,.auth-page .auth-brand-icon,
  .auth-page .auth-heading,.auth-page .auth-form > label,.auth-page .auth-submit,
  .auth-page .auth-passkey-actions,.auth-page .auth-switch,.auth-page .auth-footer,
  .auth-page .auth-submit::before,.auth-page .auth-passkey-actions *::after {
    animation:none !important; transition:none !important;
  }
}


.auth-page .auth-password-wrap input { padding-left:14px !important; }
.auth-page .auth-password-toggle { right:8px; top:50%; transform:translateY(-50%); width:34px; height:32px; border:0; outline:0; box-shadow:none; background:transparent; color:rgba(255,245,220,.78); }
.auth-page .auth-password-toggle svg { display:block; width:21px; height:21px; }
.auth-page .auth-password-toggle:hover { color:#f3d99e; background:transparent; }
.auth-page .auth-password-toggle:focus-visible { outline:1px solid rgba(232,202,137,.7); outline-offset:1px; }
.auth-page .auth-password-toggle:active { transform:translateY(-50%); background:transparent; }
.auth-page .auth-password-wrap:focus-within .auth-password-toggle { color:#f0d18a; filter:drop-shadow(0 0 5px rgba(240,209,138,.38)); }
.auth-page .auth-password-lock { position:absolute; z-index:1; left:12px; top:50%; transform:translateY(-50%); display:grid; place-items:center; width:17px; height:19px; color:#e8ca89; opacity:.9; pointer-events:none; }
.auth-page .auth-password-lock svg { display:block; width:17px; height:17px; }
.auth-page .auth-password-wrap input { padding-left:38px !important; }
.auth-page .auth-password-wrap:focus-within .auth-password-lock { color:#fff0bd; filter:drop-shadow(0 0 5px rgba(240,209,138,.5)); }
/* Storyboard details: password reveal, biometric labels and success transition */
.auth-page .auth-password-wrap { position:relative; display:flex; align-items:center; width:100%; }
.auth-page .auth-password-wrap input { width:100%; padding-right:48px !important; }
.auth-page .auth-password-toggle { position:absolute; right:8px; top:50%; transform:translateY(-50%); display:grid; place-items:center; width:32px; height:30px; padding:0; border:0; border-radius:8px; background:transparent; color:#e8ca89; font-size:19px; line-height:1; cursor:pointer; transition:color .2s ease,background .2s ease,transform .2s ease; }
.auth-page .auth-password-toggle:hover { color:#fff0bd; background:rgba(232,202,137,.12); }
.auth-page .auth-password-toggle:active { transform:translateY(-50%) scale(.88); }
.auth-page .auth-passkey-actions .auth-faceid-button,.auth-page .auth-passkey-actions .auth-fingerprint-button { gap:3px; min-height:104px; }
.auth-page .auth-bio-caption { display:block; color:rgba(246,224,178,.82); font-size:10px; font-weight:600; letter-spacing:.35px; text-align:center; }
.auth-page .auth-faceid-button:hover .auth-bio-caption,.auth-page .auth-fingerprint-button:hover .auth-bio-caption { color:#fff0bd; text-shadow:0 0 10px rgba(240,209,138,.5); }
.auth-page .auth-fingerprint-button rect { stroke:#d6ad5f; stroke-opacity:.45; }
.auth-page .auth-fingerprint-button .auth-scan-line { stroke:#ffe2a0; filter:drop-shadow(0 0 7px #d9b66f); }
.auth-page .auth-success-check { display:grid; place-items:center; width:25px; height:25px; flex:0 0 25px; border:1.5px solid rgba(54,119,74,.55); border-radius:50%; background:rgba(54,119,74,.13); color:#245c36; font-size:17px; animation:cafeSuccessPop .42s cubic-bezier(.18,.9,.25,1.4) both; }
.auth-page .auth-card--success { border-color:rgba(220,194,133,.9); box-shadow:0 0 0 1px rgba(220,194,133,.12),0 25px 85px rgba(0,0,0,.58),0 0 36px rgba(216,180,103,.15); }
.auth-page .auth-card--success .auth-submit { background:linear-gradient(105deg,#d8c28a,#f5e6b5 52%,#c8a96a); }
.auth-page .auth-card--success .auth-submit::before { animation:none; opacity:0; }
@keyframes cafeSuccessPop { from { opacity:0; transform:scale(.45) rotate(-35deg); } to { opacity:1; transform:scale(1) rotate(0); } }
@keyframes cafeCaretBlink { 0%,48% { caret-color:#f6d994; } 49%,100% { caret-color:transparent; } }
.auth-page .auth-form input:focus { animation:cafeCaretBlink 1.05s step-end infinite; }
@media (max-width:600px) { .auth-page .auth-passkey-actions .auth-faceid-button,.auth-page .auth-passkey-actions .auth-fingerprint-button { min-height:82px; } .auth-page .auth-bio-caption { font-size:9px; } .auth-page .auth-password-toggle { right:5px; } }


/* Keep the password eye perfectly stationary in every interaction state */
.auth-page .auth-password-wrap .auth-password-toggle,
.auth-page .auth-password-wrap .auth-password-toggle:hover,
.auth-page .auth-password-wrap .auth-password-toggle:focus,
.auth-page .auth-password-wrap .auth-password-toggle:focus-visible,
.auth-page .auth-password-wrap .auth-password-toggle:active {
  position:absolute !important;
  top:50% !important;
  right:8px !important;
  transform:translateY(-50%) !important;
  translate:none !important;
  scale:1 !important;
  rotate:0deg !important;
  margin:0 !important;
  animation:none !important;
  transition:color .2s ease,filter .2s ease !important;
}
.auth-page .auth-password-wrap .auth-password-toggle:active { background:transparent !important; }


/* Increase the glass transparency so the cafe background is more visible */
.auth-page .auth-card {
  background:
    radial-gradient(circle at 78% 20%, rgba(205,158,79,.055), transparent 34%),
    linear-gradient(145deg, rgba(29,28,24,.57), rgba(13,17,15,.62)) !important;
  border-color:rgba(226,199,143,.48);
  backdrop-filter:blur(13px) saturate(112%);
  -webkit-backdrop-filter:blur(13px) saturate(112%);
  box-shadow:0 25px 75px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,245,215,.09),inset 0 0 30px rgba(219,184,111,.035);
}
.auth-page .auth-card--success {
  background:
    radial-gradient(circle at 78% 20%, rgba(205,158,79,.075), transparent 34%),
    linear-gradient(145deg, rgba(29,28,24,.61), rgba(13,17,15,.66)) !important;
}


/* Animated champagne Welcome back heading */
.auth-page .auth-heading h1 {
  position:relative;
  display:inline-block;
  color:#f4ead2;
  background:linear-gradient(105deg,#fff8e8 0%,#e5c987 24%,#fffdf5 42%,#cda85f 58%,#fff1cf 76%,#f4ead2 100%);
  background-size:220% auto;
  -webkit-background-clip:text;
  background-clip:text;
  -webkit-text-fill-color:transparent;
  text-shadow:0 0 18px rgba(225,190,115,.12);
  animation:cafeWelcomeReveal .9s cubic-bezier(.18,.78,.24,1) both,cafeWelcomeShimmer 5s 1s linear infinite,cafeWelcomeGlow 3.4s 1.2s ease-in-out infinite;
  will-change:background-position,filter,transform;
}
.auth-page .auth-heading h1::after {
  content:"";
  position:absolute;
  left:50%; bottom:-7px;
  width:0; height:1px;
  transform:translateX(-50%);
  background:linear-gradient(90deg,transparent,#e7c77f,transparent);
  box-shadow:0 0 9px rgba(231,199,127,.5);
  animation:cafeWelcomeUnderline .75s .55s ease-out forwards;
}
@keyframes cafeWelcomeReveal {
  from { opacity:0; transform:translateY(15px) scale(.97); filter:blur(5px); }
  to { opacity:1; transform:translateY(0) scale(1); filter:blur(0); }
}
@keyframes cafeWelcomeShimmer { to { background-position:220% center; } }
@keyframes cafeWelcomeGlow {
  0%,100% { filter:drop-shadow(0 0 2px rgba(225,190,115,.12)); }
  50% { filter:drop-shadow(0 0 9px rgba(225,190,115,.32)); }
}
@keyframes cafeWelcomeUnderline { to { width:76%; } }
@media (prefers-reduced-motion:reduce) {
  .auth-page .auth-heading h1,.auth-page .auth-heading h1::after { animation:none !important; }
  .auth-page .auth-heading h1 { background-position:center; }
}


/* More expressive restaurant, email and password micro-interactions */
.auth-page .auth-form > label {
  position:relative;
  color:rgba(255,239,207,.9);
  transform-origin:50% 100%;
  animation:cafeFieldEnter .72s cubic-bezier(.2,.75,.25,1) both;
}
.auth-page .auth-form > label:nth-of-type(1) { animation-delay:.24s; }
.auth-page .auth-form > label:nth-of-type(2) { animation-delay:.36s; }
.auth-page .auth-form > label:nth-of-type(3) { animation-delay:.48s; }
.auth-page .auth-form > label:focus-within {
  color:#ffe5a8;
  text-shadow:0 0 12px rgba(233,196,119,.22);
}
.auth-page .auth-form > label > input,
.auth-page .auth-password-wrap {
  border:1px solid rgba(230,211,174,.23);
  background:rgba(245,238,221,.065);
  box-shadow:inset 0 1px 8px rgba(0,0,0,.12);
  transition:background .28s ease,border-color .28s ease,box-shadow .28s ease,transform .28s cubic-bezier(.2,.8,.2,1);
}
.auth-page .auth-form > label > input:hover,
.auth-page .auth-password-wrap:hover {
  background:rgba(245,238,221,.09);
  border-color:rgba(231,199,127,.46);
}
.auth-page .auth-form > label:focus-within > input,
.auth-page .auth-password-wrap:focus-within {
  background:rgba(245,238,221,.105);
  border-color:rgba(244,211,145,.95);
  box-shadow:0 0 0 1px rgba(244,211,145,.2),0 0 18px rgba(221,181,100,.2),inset 0 0 12px rgba(221,181,100,.055);
  transform:translateY(-1px);
}
.auth-page .auth-form input::placeholder {
  color:rgba(246,239,224,.48);
  transition:color .25s ease,letter-spacing .25s ease,opacity .25s ease;
}
.auth-page .auth-form input:focus::placeholder {
  color:rgba(255,239,207,.7);
  letter-spacing:.2px;
}
.auth-page .auth-form input:focus-visible { outline:none; }
.auth-page .auth-password-lock { transition:color .25s ease,filter .25s ease; }
.auth-page .auth-password-wrap:focus-within .auth-password-lock {
  color:#ffe4a5;
  filter:drop-shadow(0 0 7px rgba(240,209,138,.75));
}
.auth-page .auth-password-toggle svg { transition:filter .25s ease; }
.auth-page .auth-password-wrap:focus-within .auth-password-toggle svg {
  filter:drop-shadow(0 0 5px rgba(240,209,138,.45));
}
@keyframes cafeFieldEnter {
  0% { opacity:0; transform:translateY(15px) scale(.985); filter:blur(3px); }
  70% { opacity:1; transform:translateY(-1px) scale(1.003); filter:blur(0); }
  100% { opacity:1; transform:translateY(0) scale(1); filter:blur(0); }
}
/* Lighter, clearer glass card and translucent form surfaces */
.auth-page .auth-card {
  background:
    radial-gradient(circle at 78% 18%,rgba(205,158,79,.035),transparent 36%),
    linear-gradient(145deg,rgba(25,25,22,.37),rgba(10,14,12,.43)) !important;
  border-color:rgba(226,199,143,.43);
  backdrop-filter:blur(10px) saturate(108%);
  -webkit-backdrop-filter:blur(10px) saturate(108%);
  box-shadow:0 22px 65px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,245,215,.07);
}
.auth-page .auth-card--success {
  background:linear-gradient(145deg,rgba(25,25,22,.43),rgba(10,14,12,.48)) !important;
}
@media (prefers-reduced-motion:reduce) {
  .auth-page .auth-form > label { animation:none !important; }
  .auth-page .auth-form > label > input,.auth-page .auth-password-wrap,
  .auth-page .auth-form input::placeholder { transition:none !important; }
}


/* Rounded password field border */
.auth-page .auth-password-wrap {
  border-radius: 14px !important;
  overflow: hidden;
}
.auth-page .auth-password-wrap input {
  border-radius: 14px !important;
}


`}
</style>
      <main className="narrow auth-page">
      {!register && <canvas ref={cursorCanvasRef} className="auth-cursor-trail" aria-hidden="true" />}
      <div className="auth-decoration auth-decoration-one" />
      <div className="auth-decoration auth-decoration-two" />

      <section className={`auth-card${loginSuccess ? " auth-card--success" : ""}`}>
        <div className="auth-brand">
          <div className="auth-brand-icon">{restaurantName.trim().charAt(0).toUpperCase()}</div>
          <div>
            <p className="auth-brand-name">{restaurantName}</p>
          </div>
        </div>

        <div className="auth-heading">
          <h1>
            {register ? 'Create your account' : 'Welcome back.'}
          </h1>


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

              <span className="auth-password-lock" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <rect x="5" y="10" width="14" height="11" rx="2.2" stroke="currentColor" strokeWidth="1.6"/>
                  <path d="M8 10V7.5a4 4 0 0 1 8 0V10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
                  <circle cx="12" cy="15.5" r="1.2" fill="currentColor"/>
                </svg>
              </span>
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                minLength="8"
                autoComplete={register ? 'new-password' : 'current-password'}
                required
              />
              <button className="auth-password-toggle" type="button"
                onClick={() => setShowPassword(value => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}>
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M2.2 12s3.5-6.2 9.8-6.2 9.8 6.2 9.8 6.2-3.5 6.2-9.8 6.2S2.2 12 2.2 12Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                  <circle cx="12" cy="12" r="3.1" stroke="currentColor" strokeWidth="1.7"/>
                  {showPassword && <path d="M4 4l16 16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>}
                </svg>
              </button>
            </div>
          </label>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button className="auth-submit" type="submit" disabled={busy}>
            <span className={loginSuccess ? 'auth-submit-success' : ''}>
              {loginSuccess ? 'Welcome! Opening dashboard' : busy ? 'Verifying securely...' : register ? 'Create your account' : 'Sign in to dashboard'}
            </span>
            {loginSuccess ? <span className="auth-success-check" aria-hidden="true">✓</span> : !busy && <span className="auth-button-arrow">→</span>}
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
              }} aria-label="Sign in with Face ID" title="Sign in with Face ID"><FaceScanGraphic /><span className="auth-bio-caption">Face Unlock</span></button>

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
              }} aria-label="Sign in with Fingerprint" title="Sign in with Fingerprint"><FingerprintScanGraphic /><span className="auth-bio-caption">Fingerprint</span></button>

              <button
                className="auth-passkey-register-link auth-biometric-setup"
                type="button"
                disabled={busy}
                aria-expanded={showBiometricSetup}
                onClick={() => setShowBiometricSetup(value => !value)}
              >
                {showBiometricSetup ? '✕ Cancel setup' : '＋ Set up biometric'}
              </button>
              {showBiometricSetup && (
                <div className="auth-biometric-setup-choices">
                  <span>Choose what to set up</span>
                  <button className="auth-passkey-register-link" type="button" disabled={busy} onClick={() => setupDeviceBiometric('Face unlock')}>Face Unlock</button>
                  <button className="auth-passkey-register-link" type="button" disabled={busy} onClick={() => setupDeviceBiometric('Fingerprint')}>Fingerprint</button>
                </div>
              )}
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
    </>
  );
}
