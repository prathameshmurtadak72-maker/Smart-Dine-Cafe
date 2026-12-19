/**
 * Safely reads the role claim from the session JWT.
 * Invalid, absent, or malformed tokens are treated as unauthenticated.
 */
export function tokenRole(storage = globalThis.sessionStorage) {
  try {
    const token = storage?.getItem('token');
    if (!token) return null;
    const payload = token.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = decodeURIComponent(Array.from(atob(normalized), c =>
      '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
    return JSON.parse(decoded).role || null;
  } catch {
    return null;
  }
}
