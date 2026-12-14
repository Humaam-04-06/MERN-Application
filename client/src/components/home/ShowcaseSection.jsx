import { useContext, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import menuAdminImg from '../../assets/showcase/menu-admin.webp';
import menuCategoriesImg from '../../assets/showcase/menu-categories.webp';
import menuDispatchImg from '../../assets/showcase/menu-dispatch.webp';
import menuStockroomImg from '../../assets/showcase/menu-stockroom.webp';
import { ThemeContext } from '../../context/ThemeContext.jsx';
import { sanitizeNavUrl } from '../../lib/sanitizeUrl.js';
import InfiniteMenu from '../ui/InfiniteMenu.jsx';

const SHOWCASE_ITEMS = [
  {
    image: menuStockroomImg,
    link: '/products',
    title: 'Live Stockroom',
    description: 'Monitor real-time stock quantities across every aisle and shelf.',
  },
  {
    image: menuDispatchImg,
    link: '/orders',
    title: 'Order Dispatch',
    description: 'Follow customer orders from cart checkout through confirmed delivery.',
  },
  {
    image: menuCategoriesImg,
    link: '/products?view=categories',
    title: 'Smart Categories',
    description: 'Browse cleanly organized collections with instant catalog filtering.',
  },
  {
    image: menuAdminImg,
    link: '/admin',
    title: 'Admin Console',
    description: 'Staff console for inventory counts, categories, orders, and user roles (admin sign-in required).',
  },
];

export function ShowcaseSection() {
  const navigate = useNavigate();
  const themeCtx = useContext(ThemeContext);
  const isDark = themeCtx?.isDark ?? false;

  const items = useMemo(() => SHOWCASE_ITEMS, []);

  return (
    <section
      aria-label="Explore STOW workflows"
      className="relative w-full border-t border-border bg-bg text-ink"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 pt-12 pb-4 sm:flex-row sm:items-end sm:justify-between sm:px-8">
        <div>
          <h2 className="font-display text-3xl text-primary sm:text-4xl">
            Every workflow on one globe
          </h2>
          <p className="mt-1 max-w-xl text-sm text-ink-muted sm:text-base">
            Drag the sphere or use arrow keys to explore live inventory, categories, dispatch, and admin tools.
          </p>
        </div>
      </div>

      <div className="relative h-[560px] w-full sm:h-[640px]">
        <InfiniteMenu
          items={items}
          count={160}
          tileSize={0.63}
          roundness={0.2}
          zoom={1.65}
          pullBack={1}
          stretch={0.6}
          inertia={0.6}
          autoplay={3}
          grayscale={true}
          dim={0.5}
          intro={true}
          showInfo={true}
          theme={isDark ? 'dark' : 'light'}
          onItemClick={(item) => {
            const target = sanitizeNavUrl(item?.link, { fallback: '/products' });
            if (target.startsWith('/')) {
              navigate(target);
            }
          }}
        />
      </div>
    </section>
  );
}
