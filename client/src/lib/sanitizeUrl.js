export function sanitizeNavUrl(rawUrl, { fallback = '#', allowDataImage = false } = {}) {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '');
  if (/^(javascript|vbscript):/i.test(normalized)) {
    return fallback;
  }

  const slashNormalized = normalized.replace(/\\/g, '/');
  if (
    (slashNormalized.startsWith('/') && !slashNormalized.startsWith('//')) ||
    normalized.startsWith('./') ||
    normalized.startsWith('../') ||
    normalized.startsWith('#')
  ) {
    return trimmed;
  }

  if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(normalized)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return trimmed;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

const SAFE_RASTER_DATA_URI = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_PRODUCT_DATA_URI_LEN = 1_100_000;
const MAX_AVATAR_DATA_URI_LEN = 750_000;

export function sanitizeImageUrl(rawUrl, fallback = '') {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_PRODUCT_DATA_URI_LEN) return fallback;

  const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '');
  if (SAFE_RASTER_DATA_URI.test(normalized)) {
    return trimmed;
  }
  if (/^(javascript|vbscript|data):/i.test(normalized)) {
    return fallback;
  }

  const slashNormalized = normalized.replace(/\\/g, '/');
  if (slashNormalized.startsWith('/') && !slashNormalized.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

/** Sanitizes profile avatar URLs, allowing https:, safe relative paths, and PNG/JPEG/WebP data URIs. */
export function sanitizeAvatarUrl(rawUrl, fallback = '') {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_DATA_URI_LEN) return fallback;
  return sanitizeImageUrl(trimmed, fallback);
}
