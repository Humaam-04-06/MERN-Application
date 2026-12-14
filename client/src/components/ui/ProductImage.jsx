import { PackageOpenIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState } from 'react';
import { optimizeImageDelivery } from '../../lib/optimizeImage.js';

/** Renders a sanitized product photo with WebP/Cloudinary optimization and broken-image fallback. */
export function ProductImage({
  imageUrl,
  name,
  className = 'relative aspect-[4/3] w-full overflow-hidden bg-surface-muted',
  iconSize = 32,
}) {
  const { sourceSrcSet, sourceType, fallbackSrc } = optimizeImageDelivery(imageUrl);
  const [failedSrc, setFailedSrc] = useState('');
  const safeSrc = fallbackSrc && failedSrc !== fallbackSrc ? fallbackSrc : '';

  return (
    <div className={className}>
      {safeSrc ? (
        <picture className="block h-full w-full">
          {sourceSrcSet && <source srcSet={sourceSrcSet} type={sourceType} />}
          <img
            src={safeSrc}
            alt={name || 'Product image'}
            loading="lazy"
            decoding="async"
            onError={() => setFailedSrc(fallbackSrc)}
            className="h-full w-full object-cover"
          />
        </picture>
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
