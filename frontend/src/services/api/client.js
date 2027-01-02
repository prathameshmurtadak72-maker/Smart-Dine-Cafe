
export async function api(path, body, method) {
  const token = sessionStorage.getItem('token');

  const requestMethod = method || (body ? 'POST' : 'GET');

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const isPasskeyRequest = normalizedPath.startsWith('/auth/login/passkey/');
  const isTableQrImageRequest = /^\/owner\/tables\/[^/]+\/qr$/.test(normalizedPath);
  const res = await fetch('/api/v1' + normalizedPath, {
    method: requestMethod,
    headers: {
      'Accept': isTableQrImageRequest ? 'image/png' : 'application/json',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` })
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    ...(isPasskeyRequest && { cache: 'no-store' })
  });

  if (res.status === 401 && !path.startsWith('/auth')) {
    sessionStorage.clear();
    location.assign('/login');
    throw new Error('Session expired. Please login again.');
  }

  if (!res.ok) {
    let message = '';
    if (typeof res.text === 'function') {
      const raw = await res.text().catch(() => '');
      if (raw) {
        try {
          const data = JSON.parse(raw);
          message = data.detail || data.message || data.title || '';
        } catch {
          message = raw.replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim();
        }
      }
    } else if (typeof res.json === 'function') {
      const data = await res.json().catch(() => ({}));
      message = data.detail || data.message || data.title || '';
    }
    if (res.status === 404 && isPasskeyRequest && /No static resource/i.test(message)) {
      message = 'Passkey API is not available on the running backend. Restart/update the Smart Dine backend so its latest AuthController passkey endpoints are loaded.';
    }
    throw new Error(message || `Request failed (HTTP ${res.status}).`);
  }

  if (res.status === 204) return null;

  const contentType = res.headers.get('content-type') || '';

  if (contentType.includes('image/')) {
    return await res.blob();
  }

  return await res.json();
}
