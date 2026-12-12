import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { api, resetCsrfCache, resolveApiBaseUrl } from '../../src/lib/api.js';

let seenCsrfHeader = null;

const server = setupServer(
  http.get('/api/csrf-token', () =>
    HttpResponse.json({ csrfToken: 'signed-csrf-token-123' })
  ),
  http.post('/api/orders', ({ request }) => {
    seenCsrfHeader = request.headers.get('x-csrf-token');
    return HttpResponse.json({ ok: true }, { status: 201 });
  })
);

describe('Axios API client with CSRF and zero localStorage auth (unit)', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    resetCsrfCache();
    seenCsrfHeader = null;
    localStorage.clear();
    sessionStorage.clear();
  });
  afterAll(() => server.close());

  it('uses withCredentials=true, fetches and attaches X-CSRF-Token on POST, and never touches localStorage', async () => {
    expect(api.defaults.withCredentials).toBe(true);

    const res = await api.post('/orders', { items: [] });
    expect(res.status).toBe(201);
    expect(seenCsrfHeader).toBe('signed-csrf-token-123');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('validates VITE_API_URL so insecure remote origins fail in production while /api and https succeed', () => {
    expect(resolveApiBaseUrl('/api', true)).toBe('/api');
    expect(resolveApiBaseUrl('https://api.example.com/api', true)).toBe('https://api.example.com/api');
    expect(() => resolveApiBaseUrl('http://evil.example.com/api', true)).toThrow(/https/i);
  });

  it('rejects cleanly when CSRF token refresh fails on 403 CSRF_INVALID retry', async () => {
    server.use(
      http.post('/api/orders', () =>
        HttpResponse.json({ error: { code: 'CSRF_INVALID', message: 'Invalid CSRF' } }, { status: 403 })
      ),
      http.get('/api/csrf-token', () =>
        HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'CSRF down' } }, { status: 500 })
      )
    );

    await expect(api.post('/orders', {})).rejects.toThrow();
  });
});
