import axios from 'axios';

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

let cachedCsrfToken = null;
let pendingCsrfPromise = null;

export function resetCsrfCache() {
  cachedCsrfToken = null;
  pendingCsrfPromise = null;
}

export function resolveApiBaseUrl(
  rawUrl = import.meta.env.VITE_API_URL,
  isProd = import.meta.env.PROD
) {
  const value = String(rawUrl || '/api').trim();
  if (value.startsWith('/')) {
    return value;
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Invalid VITE_API_URL configuration');
  }

  if (parsed.protocol === 'https:') {
    return value;
  }

  if (
    !isProd &&
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  ) {
    return value;
  }

  throw new Error('VITE_API_URL must use a relative path or HTTPS in production');
}

export const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
  timeout: 15_000,
});

async function fetchCsrfToken() {
  if (!pendingCsrfPromise) {
    pendingCsrfPromise = api
      .get('/csrf-token')
      .then((res) => {
        cachedCsrfToken = res.data?.csrfToken || null;
        return cachedCsrfToken;
      })
      .finally(() => {
        pendingCsrfPromise = null;
      });
  }
  return pendingCsrfPromise;
}

api.interceptors.request.use(async (config) => {
  const method = String(config.method || 'get').toLowerCase();
  if (MUTATING_METHODS.has(method)) {
    const token = cachedCsrfToken || (await fetchCsrfToken());
    if (token) {
      config.headers = config.headers || {};
      config.headers['X-CSRF-Token'] = token;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config;
    const code = error?.response?.data?.error?.code;

    if (
      error?.response?.status === 403 &&
      code === 'CSRF_INVALID' &&
      original &&
      !original._csrfRetried
    ) {
      original._csrfRetried = true;
      resetCsrfCache();
      try {
        const freshToken = await fetchCsrfToken();
        if (freshToken) {
          original.headers = original.headers || {};
          original.headers['X-CSRF-Token'] = freshToken;
        }
        return api(original);
      } catch (refreshError) {
        resetCsrfCache();
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);
