import { sanitizeImageUrl } from './sanitizeUrl.js';

const SAFE_CATALOG_JPG = /^(\/catalog\/[a-z0-9-]+)\.jpe?g$/i;
const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?!f_auto)(.+)$/i;

/** Resolves preferred <picture> sourceSet and raw fallback src for catalog and Cloudinary images. */
export function optimizeImageDelivery(rawUrl, { maxWidth = 800 } = {}) {
  const safe = sanitizeImageUrl(rawUrl, '');
  if (!safe) {
    return { sourceSrcSet: '', sourceType: undefined, fallbackSrc: '' };
  }

  const localMatch = SAFE_CATALOG_JPG.exec(safe);
  if (localMatch) {
    return {
      sourceSrcSet: `${localMatch[1]}.webp`,
      sourceType: 'image/webp',
      fallbackSrc: safe,
    };
  }

  const cloudMatch = CLOUDINARY_UPLOAD.exec(safe);
  if (cloudMatch) {
    const width = Math.max(120, Math.min(1600, Math.round(Number(maxWidth) || 800)));
    return {
      sourceSrcSet: `${cloudMatch[1]}f_auto,q_auto,w_${width},c_limit/${cloudMatch[2]}`,
      sourceType: undefined,
      fallbackSrc: safe,
    };
  }

  return { sourceSrcSet: '', sourceType: undefined, fallbackSrc: safe };
}
