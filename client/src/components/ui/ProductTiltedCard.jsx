import { PackageOpenIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState } from 'react';
import { formatPrice } from '../../lib/formatters.js';
import { sanitizeImageUrl } from '../../lib/sanitizeUrl.js';
import TiltedCard, { TiltedCardLayer } from './TiltedCard.jsx';

/** Renders a STOW product photo inside an interactive 3D TiltedCard with floating category & stock layers. */
export function ProductTiltedCard({
  product,
  height = '240px',
  intro = true,
  introDelay = 0,
  backContent = null,
  showTooltip = true,
  showOverlayTags = true,
  captionText,
  className = '',
}) {
  const candidateSrc = sanitizeImageUrl(product?.imageUrl);
  const [failedSrc, setFailedSrc] = useState('');
  const safeSrc = candidateSrc && failedSrc !== candidateSrc ? candidateSrc : '';

  const stockNum = Math.max(0, Number(product?.stock ?? 0));
  const inStock = stockNum > 0;
  const categoryName = product?.category?.name || 'Catalog';
  const resolvedCaption =
    captionText || `${product?.name || 'Item'} — ${formatPrice(product?.price)}`;

  return (
    <TiltedCard
      imageSrc={safeSrc}
      altText={product?.name || 'Product image'}
      captionText={resolvedCaption}
      showTooltip={showTooltip}
      containerWidth="100%"
      containerHeight={height}
      imageWidth="100%"
      imageHeight={height}
      rotateAmplitude={11}
      scaleOnHover={1.04}
      glare={0.42}
      glareColor="#fefadc"
      shadow={0.42}
      parallax={1}
      radius="var(--radius-lg)"
      intro={intro}
      introDelay={introDelay}
      backContent={backContent}
      onImageError={(src) => setFailedSrc(src)}
      className={className}
    >
      {!safeSrc && (
        <div
          className="flex h-full w-full items-center justify-center bg-surface-muted text-ink-muted"
          aria-hidden="true"
        >
          <HugeiconsIcon icon={PackageOpenIcon} size={38} strokeWidth={1.5} />
        </div>
      )}

      {showOverlayTags && (
        <TiltedCardLayer depth={28}>
          <div className="pointer-events-none flex items-start justify-between gap-2 p-3">
            <span className="rounded-full border border-border bg-surface/90 px-2.5 py-1 text-xs font-medium text-ink shadow-sm backdrop-blur-xs">
              {categoryName}
            </span>
            <span
              className={
                inStock
                  ? 'rounded-full border border-primary/30 bg-surface/90 px-2.5 py-1 text-xs font-semibold text-primary shadow-sm backdrop-blur-xs'
                  : 'rounded-full border border-danger/40 bg-danger-soft/95 px-2.5 py-1 text-xs font-semibold text-danger shadow-sm backdrop-blur-xs'
              }
            >
              {inStock ? `${stockNum} in stock` : 'Out of stock'}
            </span>
          </div>
        </TiltedCardLayer>
      )}
    </TiltedCard>
  );
}
