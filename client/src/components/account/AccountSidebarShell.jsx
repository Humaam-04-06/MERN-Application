import {
  IconArrowLeft,
  IconBrandTabler,
  IconBuildingStore,
  IconPackage,
  IconShieldCheck,
  IconShoppingCart,
  IconUserBolt,
} from '@tabler/icons-react';
import { Package } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import { Sidebar, SidebarBody, SidebarLink } from '../ui/sidebar.tsx';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function BrandWordmark({ open }) {
  return (
    <Link
      to="/"
      aria-label="STOW Home"
      className="relative z-20 flex items-center gap-2.5 py-1 text-base font-normal text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-primary text-primary-ink">
        <Package className="h-4 w-4" aria-hidden="true" />
      </span>
      {open && (
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="font-display text-lg whitespace-pre text-primary"
        >
          STOW Desk
        </motion.span>
      )}
    </Link>
  );
}

/** Wraps protected user views inside the expandable Aceternity Sidebar themed for STOW. */
export function AccountSidebarShell({ activePath = '/dashboard', children }) {
  const auth = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await auth.logout();
      toast.success('Signed out');
    } catch {
      toast.warning('Signed out with a server warning');
    } finally {
      setSigningOut(false);
      navigate('/login', { replace: true });
    }
  };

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

  navLinks.push({
    label: signingOut ? 'Signing out...' : 'Sign out',
    href: '#',
    onClick: handleLogout,
    icon: <IconArrowLeft className="h-5 w-5 shrink-0 text-danger" aria-hidden="true" />,
  });

  const displayName = auth.user?.name || 'Customer';

  return (
    <div className="mx-auto flex min-h-[72vh] w-full flex-1 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface text-ink md:flex-row">
      <Sidebar open={open} setOpen={setOpen}>
        <SidebarBody className="justify-between gap-10 border-b border-border bg-surface-muted/65 dark:bg-surface-muted/65 md:border-b-0 md:border-r">
          <div className="flex flex-1 flex-col overflow-x-hidden overflow-y-auto">
            <BrandWordmark open={open} />
            <nav aria-label="Account workspace navigation" className="mt-8 flex flex-col gap-1.5">
              {navLinks.map((link) => {
                const isActive = activePath === link.href;
                return (
                  <SidebarLink
                    key={link.label}
                    link={link}
                    onClick={() => setOpen(false)}
                    className={
                      isActive
                        ? 'rounded-[var(--radius-sm)] bg-surface px-1.5 font-semibold text-primary'
                        : 'rounded-[var(--radius-sm)] px-1.5 hover:bg-surface/70'
                    }
                    labelClassName={
                      isActive
                        ? 'text-primary dark:text-primary font-semibold'
                        : 'text-ink dark:text-ink'
                    }
                  />
                );
              })}
            </nav>
          </div>

          <div className="border-t border-border pt-3">
            <SidebarLink
              link={{
                label: displayName,
                href: '/profile',
                icon: (
                  <span
                    aria-hidden="true"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-ink"
                  >
                    {getInitials(displayName)}
                  </span>
                ),
              }}
              labelClassName="text-ink dark:text-ink font-medium"
            />
          </div>
        </SidebarBody>
      </Sidebar>

      <div className="flex flex-1 flex-col bg-bg/45 p-5 sm:p-8">{children}</div>
    </div>
  );
}
