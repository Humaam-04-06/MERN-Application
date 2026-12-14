import { useEffect, useState } from 'react';
import { cn } from '../../lib/cn.js';
import { sanitizeAvatarUrl } from '../../lib/sanitizeUrl.js';

const SIZE_CLASSES = {
  xs: 'h-5 w-5 text-[10px]',
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-20 w-20 text-xl',
};

export function getUserInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

/** Renders the user's sanitized avatar photo with an automatic initials fallback. */
export function UserAvatar({ user, src, alt, size = 'sm', className = '' }) {
  const safeSrc = sanitizeAvatarUrl(src !== undefined ? src : user?.avatarUrl);
  const [failedSrc, setFailedSrc] = useState('');

  useEffect(() => {
    setFailedSrc('');
  }, [safeSrc]);

  const showImage = Boolean(safeSrc && failedSrc !== safeSrc);
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.sm;
  const label = alt ?? `${user?.name || 'Member'} profile photo`;

  return (
    <span
      className={cn(
        'relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-primary font-semibold text-primary-ink select-none',
        sizeClass,
        className
      )}
    >
      {showImage ? (
        <img
          src={safeSrc}
          alt={label}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(safeSrc)}
        />
      ) : (
        <span aria-hidden="true">{getUserInitials(user?.name)}</span>
      )}
    </span>
  );
}
