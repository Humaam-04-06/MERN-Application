import {
  IconBrandTabler,
  IconBuildingStore,
  IconPackage,
  IconShieldCheck,
  IconShoppingCart,
  IconUserBolt,
} from '@tabler/icons-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import { WorkspaceSidebarShell } from '../layout/WorkspaceSidebarShell.jsx';

/** Wraps protected customer views inside the shared expandable Aceternity Sidebar. */
export function AccountSidebarShell({ activePath = '/dashboard', children }) {
  const auth = useAuth();
  const cart = useCart();

  const navLinks = [
    {
      label: 'Dashboard',
      href: '/dashboard',
      icon: (
        <IconBrandTabler
          className={
            activePath === '/dashboard'
              ? 'h-5 w-5 shrink-0 text-primary'
              : 'h-5 w-5 shrink-0 text-ink-muted'
          }
          aria-hidden="true"
        />
      ),
    },
    {
      label: 'Order History',
      href: '/orders',
      icon: (
        <IconPackage
          className={
            activePath === '/orders'
              ? 'h-5 w-5 shrink-0 text-primary'
              : 'h-5 w-5 shrink-0 text-ink-muted'
          }
          aria-hidden="true"
        />
      ),
    },
    {
      label: 'Profile & Security',
      href: '/profile',
      icon: (
        <IconUserBolt
          className={
            activePath === '/profile'
              ? 'h-5 w-5 shrink-0 text-primary'
              : 'h-5 w-5 shrink-0 text-ink-muted'
          }
          aria-hidden="true"
        />
      ),
    },
    {
      label: cart.totalItems > 0 ? `Cart (${cart.totalItems})` : 'Shopping Cart',
      href: '/cart',
      icon: <IconShoppingCart className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />,
    },
    {
      label: 'Browse Catalog',
      href: '/products',
      icon: <IconBuildingStore className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />,
    },
  ];

  if (auth.isAdmin) {
    navLinks.push({
      label: 'Admin Panel',
      href: '/admin',
      icon: <IconShieldCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />,
    });
  }

  return (
    <WorkspaceSidebarShell
      brandLabel="STOW Desk"
      brandHref="/"
      navAriaLabel="Account workspace navigation"
      activePath={activePath}
      navLinks={navLinks}
      footerHref="/profile"
      footerFallbackName="Customer"
    >
      {children}
    </WorkspaceSidebarShell>
  );
}
