
export async function api(path, body, method) {
  const token = sessionStorage.getItem('token');

  const requestMethod = method || (body ? 'POST' : 'GET');

  const res = await fetch('/api/v1' + path, {
    method: requestMethod,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` })
    },
    ...(body !== undefined && { body: JSON.stringify(body) })
  });

  if (res.status === 401 && !path.startsWith('/auth')) {
    sessionStorage.clear();
    location.assign('/login');
    throw new Error('Session expired. Please login again.');
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || data.message || 'Request failed.');
  }

  if (res.status === 204) return null;

  const contentType = res.headers.get('content-type') || '';

  if (contentType.includes('image/')) {
    return await res.blob();
  }

  return await res.json();
}
