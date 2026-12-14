import {
  ArrowUpRight01Icon,
  DashboardBrowsingIcon,
  Layers01Icon,
  Mail01Icon,
  PackageDeliveredIcon,
  PackageOpenIcon,
  ShoppingCart01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { formatPrice } from '../../lib/formatters.js';
import { optimizeImageDelivery } from '../../lib/optimizeImage.js';
import { sanitizeImageUrl } from '../../lib/sanitizeUrl.js';
import { Button } from '../ui/Button.jsx';
import { LogoLoop } from '../ui/LogoLoop.jsx';

const STOW_MODULE_ITEMS = [
  {
    id: 'mod-catalog',
    title: 'Catalog',
    meta: '',
    to: '/products',
    icon: PackageOpenIcon,
    hoverColor: 'var(--color-primary)',
  },
  {
    id: 'mod-categories',
    title: 'Categories',
    meta: '',
    to: '/products?view=categories',
    icon: Layers01Icon,
    hoverColor: 'var(--color-primary)',
  },
  {
    id: 'mod-cart',
    title: 'Cart',
    meta: '',
    to: '/cart',
    icon: ShoppingCart01Icon,
    hoverColor: 'var(--color-primary)',
  },
  {
    id: 'mod-orders',
    title: 'Orders',
    meta: '',
    to: '/orders',
    icon: PackageDeliveredIcon,
    hoverColor: 'var(--color-primary)',
  },
  {
    id: 'mod-mailer',
    title: 'Mail alerts',
    meta: '',
    to: '/register',
    icon: Mail01Icon,
    hoverColor: 'var(--color-primary)',
  },
  {
    id: 'mod-admin',
    title: 'Admin console',
    meta: '',
    to: '/admin',
    icon: DashboardBrowsingIcon,
    hoverColor: 'var(--color-primary)',
  },
];

function LoopThumb({ imageSrc, title, icon }) {
  const { sourceSrcSet, sourceType, fallbackSrc } = optimizeImageDelivery(imageSrc, {
    maxWidth: 160,
  });
  const [failedSrc, setFailedSrc] = useState('');
  const activeSrc = fallbackSrc && failedSrc !== fallbackSrc ? fallbackSrc : '';

  if (activeSrc) {
    return (
      <picture className="inline-block h-7 w-7 shrink-0 overflow-hidden rounded-[var(--radius-sm)]">
        {sourceSrcSet && <source srcSet={sourceSrcSet} type={sourceType} />}
        <img
          src={activeSrc}
          alt={title}
          width={28}
          height={28}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailedSrc(fallbackSrc)}
          className="h-7 w-7 shrink-0 rounded-[var(--radius-sm)] object-cover"
        />
      </picture>
    );
  }

  return (
    <HugeiconsIcon
      icon={icon || PackageOpenIcon}
      size={20}
      strokeWidth={1.6}
      aria-hidden="true"
    />
  );
}

function LoopEntry({ item, isPrimary }) {
  const ariaLabel = item.meta ? `${item.title} (${item.meta})` : item.title;

  return (
    <Link
      to={item.to}
      aria-label={ariaLabel}
      tabIndex={isPrimary ? undefined : -1}
      draggable={false}
      className="logoloop__content inline-flex items-center gap-2.5 text-ink-muted no-underline transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <span className="logoloop__node shrink-0">
        <LoopThumb imageSrc={item.imageSrc} title={item.title} icon={item.icon} />
      </span>
      <span className="font-display text-xl leading-none whitespace-nowrap text-ink transition-colors group-hover:text-primary">
        {item.title}
      </span>
      {item.meta && (
        <span className="text-xs font-medium whitespace-nowrap text-ink-muted">{item.meta}</span>
      )}
    </Link>
  );
}

export function ProductLoopSection() {
  const { data: products = [] } = useQuery({
    queryKey: ['landing-products-loop'],
    queryFn: async () => {
      const res = await api.get('/products', {
        params: { page: 1, pageSize: 12 },
      });
      return Array.isArray(res.data?.data) ? res.data.data : [];
    },
    staleTime: 60_000,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['landing-categories'],
    queryFn: async () => {
      const res = await api.get('/categories');
      return Array.isArray(res.data?.categories) ? res.data.categories : [];
    },
    staleTime: 60_000,
  });

  const loopItems = useMemo(() => {
    const productEntries = products
      .filter((product) => product && product._id && product.name)
      .map((product) => ({
        id: product._id,
        title: product.name,
        meta: formatPrice(product.price),
        imageSrc: sanitizeImageUrl(product.imageUrl),
        to: `/products/${product._id}`,
        icon: PackageOpenIcon,
        hoverColor: 'var(--color-primary)',
      }));

    if (productEntries.length > 0) {
      return productEntries;
    }

    if (categories.length > 0) {
      return categories.map((cat) => ({
        id: cat._id,
        title: cat.name,
        meta: '',
        imageSrc: '',
        to: `/products?category=${encodeURIComponent(cat._id)}`,
        icon: Layers01Icon,
        hoverColor: 'var(--color-primary)',
      }));
    }

    return STOW_MODULE_ITEMS.map((mod) => ({
      ...mod,
      imageSrc: '',
    }));
  }, [products, categories]);

  return (
    <section
      aria-label="Live product and category loop"
      className="relative w-full border-t border-border bg-bg py-10 text-ink sm:py-12"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 sm:flex-row sm:items-end sm:justify-between sm:px-8">
        <div>
          <h2 className="font-display text-3xl text-primary sm:text-4xl">
            Moving across the shelves
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-muted sm:text-base">
            Scroll or drag through active stock, categories, and STOW store tools directly connected
            to inventory.
          </p>
        </div>

        <Button
          asChild
          variant="outline"
          size="sm"
          icon={<HugeiconsIcon icon={ArrowUpRight01Icon} size={16} strokeWidth={1.8} />}
        >
          <Link to="/products">Open full catalog</Link>
        </Button>
      </div>

      <div className="mt-7">
        <LogoLoop
          logos={loopItems}
          speed={56}
          direction="left"
          logoHeight={26}
          gap={44}
          hoverSpeed={0}
          scaleOnHover
          muted={0.35}
          scrollBoost={0.25}
          fadeOut
          ariaLabel="Live stockroom item loop"
          renderItem={(item, _key, isPrimary) => <LoopEntry item={item} isPrimary={isPrimary} />}
        />
      </div>
    </section>
  );
}
