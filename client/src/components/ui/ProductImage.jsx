import { PackageOpenIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState } from 'react';
import { sanitizeImageUrl } from '../../lib/sanitizeUrl.js';

/** Renders a sanitized product photo with automatic broken-image fallback. */
export function ProductImage({
  imageUrl,
  name,
  className = 'relative aspect-[4/3] w-full overflow-hidden bg-surface-muted',
  iconSize = 32,
}) {
  const candidateSrc = sanitizeImageUrl(imageUrl);
  const [failedSrc, setFailedSrc] = useState('');
  const safeSrc = candidateSrc && failedSrc !== candidateSrc ? candidateSrc : '';

  return (
    <div className={className}>
      {safeSrc ? (
        <img
          src={safeSrc}
          alt={name || 'Product image'}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(candidateSrc)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center text-ink-muted"
          aria-hidden="true"
        >
          <HugeiconsIcon icon={PackageOpenIcon} size={iconSize} strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
}
