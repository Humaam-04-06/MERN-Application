const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isUnsafeKey(key) {
  return key.startsWith('$') || key.includes('.') || FORBIDDEN_KEYS.has(key);
}

/**
 * Recursively strips MongoDB operator keys ($), dotted keys, and prototype pollution keys.
 */
export function sanitizeValue(value) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (isUnsafeKey(key)) {
        continue;
      }
      clean[key] = sanitizeValue(val);
    }
    return clean;
  }

  return value;
}

function sanitizeObjectInPlace(target) {
  if (!target || typeof target !== 'object') return;
  for (const key of Object.keys(target)) {
    if (isUnsafeKey(key)) {
      delete target[key];
    } else {
      target[key] = sanitizeValue(target[key]);
    }
  }
}

/**
 * Express middleware that sanitizes req.body, req.params, and req.query against NoSQL injection.
 */
export function sanitizeRequest(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObjectInPlace(req.query);
  }
  next();
}
