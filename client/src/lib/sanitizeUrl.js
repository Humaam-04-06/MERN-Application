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

export function sanitizeImageUrl(rawUrl, fallback = '') {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '');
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
