import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from './client.js';

function installBrowserMocks({ token = null, fetchImpl } = {}) {
  const original = {
    sessionStorage: globalThis.sessionStorage,
    fetch: globalThis.fetch,
    location: globalThis.location
  };
  const values = new Map(token ? [['token', token]] : []);
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
    clear: () => values.clear()
  };
  let redirectedTo = null;
  globalThis.sessionStorage = storage;
  globalThis.fetch = fetchImpl;
  globalThis.location = { assign: path => { redirectedTo = path; } };
  return {
    storage,
    get redirectedTo() { return redirectedTo; },
    restore() {
      if (original.sessionStorage === undefined) delete globalThis.sessionStorage;
      else globalThis.sessionStorage = original.sessionStorage;
      if (original.fetch === undefined) delete globalThis.fetch;
      else globalThis.fetch = original.fetch;
      if (original.location === undefined) delete globalThis.location;
      else globalThis.location = original.location;
    }
  };
}

test('api sends bearer token and JSON body for authenticated writes', async () => {
  let request;
  const browser = installBrowserMocks({
    token: 'test.jwt.token',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ id: 'order-1' })
      };
    }
  });
  try {
    const result = await api('/owner/orders', { status: 'ACCEPTED' });
    assert.deepEqual(result, { id: 'order-1' });
    assert.equal(request.url, '/api/v1/owner/orders');
    assert.equal(request.options.method, 'POST');
    assert.equal(request.options.headers.Authorization, 'Bearer test.jwt.token');
    assert.equal(request.options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(request.options.body), { status: 'ACCEPTED' });
  } finally {
    browser.restore();
  }
});

test('api uses GET by default when no body is supplied', async () => {
  let request;
  const browser = installBrowserMocks({
    fetchImpl: async (_url, options) => {
      request = options;
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => []
      };
    }
  });
  try {
    assert.deepEqual(await api('/public/menu/table-token'), []);
    assert.equal(request.method, 'GET');
    assert.equal(request.headers['Content-Type'], undefined);
  } finally {
    browser.restore();
  }
});

test('api returns null for a successful 204 response', async () => {
  const browser = installBrowserMocks({
    fetchImpl: async () => ({
      ok: true,
      status: 204,
      headers: { get: () => '' }
    })
  });
  try {
    assert.equal(await api('/owner/staff/1', undefined, 'DELETE'), null);
  } finally {
    browser.restore();
  }
});

test('api requests and returns table QR PNG images for UUID table IDs', async () => {
  const image = new Blob(['png-data'], { type: 'image/png' });
  let request;
  const browser = installBrowserMocks({
    fetchImpl: async (_url, options) => {
      request = options;
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'image/png' },
        blob: async () => image
      };
    }
  });
  try {
    const tableId = '550e8400-e29b-41d4-a716-446655440000';
    assert.equal(await api(`/owner/tables/${tableId}/qr`), image);
    assert.equal(request.headers.Accept, 'image/png');
  } finally {
    browser.restore();
  }
});

test('api reports server message for failed requests', async () => {
  const browser = installBrowserMocks({
    fetchImpl: async () => ({
      ok: false,
      status: 400,
      json: async () => ({ message: 'Invalid order details' })
    })
  });
  try {
    await assert.rejects(api('/public/orders', {}), {
      message: 'Invalid order details'
    });
  } finally {
    browser.restore();
  }
});

test('api clears expired sessions and redirects protected requests to login', async () => {
  const browser = installBrowserMocks({
    token: 'expired.jwt.token',
    fetchImpl: async () => ({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Unauthorized' })
    })
  });
  try {
    await assert.rejects(api('/owner/orders'), {
      message: 'Session expired. Please login again.'
    });
    assert.equal(browser.storage.getItem('token'), null);
    assert.equal(browser.redirectedTo, '/login');
  } finally {
    browser.restore();
  }
});

test('api does not redirect on authentication endpoint 401', async () => {
  const browser = installBrowserMocks({
    token: 'old.jwt.token',
    fetchImpl: async () => ({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Invalid credentials' })
    })
  });
  try {
    await assert.rejects(api('/auth/login', {}), {
      message: 'Invalid credentials'
    });
    assert.equal(browser.storage.getItem('token'), 'old.jwt.token');
    assert.equal(browser.redirectedTo, null);
  } finally {
    browser.restore();
  }
});
