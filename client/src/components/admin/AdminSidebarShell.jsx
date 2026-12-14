import {
  IconBox,
  IconBuildingStore,
  IconCategory,
  IconDashboard,
  IconReceipt,
  IconUserBolt,
  IconUsers,
} from '@tabler/icons-react';
import { WorkspaceSidebarShell } from '../layout/WorkspaceSidebarShell.jsx';

/** Wraps protected admin pages inside the identical Aceternity Sidebar shell used by customers. */
export function AdminSidebarShell({ activePath = '/admin', children }) {
  const navLinks = [
    {
      label: 'Admin Dashboard',
      href: '/admin',
      icon: (
        <IconDashboard
          className={
            activePath === '/admin'
              ? 'h-5 w-5 shrink-0 text-primary'
              : 'h-5 w-5 shrink-0 text-ink-muted'
          }
          aria-hidden="true"
        />
      ),
    },
    {
      label: 'Products',
      href: '/admin/products',
      icon: (
        <IconBox
          className={
            activePath === '/admin/products'
              ? 'h-5 w-5 shrink-0 text-primary'
              : 'h-5 w-5 shrink-0 text-ink-muted'
          }
          aria-hidden="true"
        />
      ),
    },
    {
      label: 'Categories',
      href: '/admin/categories',
      icon: (
        <IconCategory
          className={
            activePath === '/admin/categories'
              ? 'h-5 w-5 shrink-0 text-primary'
              : 'h-5 w-5 shrink-0 text-ink-muted'
          }
          aria-hidden="true"
        />
      ),
    },
    {
      label: 'Orders',
      href: '/admin/orders',
      icon: (
        <IconReceipt
          className={
            activePath === '/admin/orders'
              ? 'h-5 w-5 shrink-0 text-primary'
              : 'h-5 w-5 shrink-0 text-ink-muted'
          }
          aria-hidden="true"
        />
      ),
    },
    {
      label: 'Users',
      href: '/admin/users',
      icon: (
        <IconUsers
          className={
            activePath === '/admin/users'
              ? 'h-5 w-5 shrink-0 text-primary'
              : 'h-5 w-5 shrink-0 text-ink-muted'
          }
          aria-hidden="true"
        />
      ),
    },
    {
      label: 'Customer View',
      href: '/dashboard',
      icon: <IconUserBolt className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />,
    },
    {
      label: 'Storefront',
      href: '/products',
      icon: <IconBuildingStore className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />,
    },
  ];

  return (
    <WorkspaceSidebarShell
      brandLabel="STOW Admin"
      brandHref="/admin"
      navAriaLabel="Admin workspace navigation"
      activePath={activePath}
      navLinks={navLinks}
      footerHref="/profile"
      footerFallbackName="Administrator"
    >
      {children}
    </WorkspaceSidebarShell>
  );
}
