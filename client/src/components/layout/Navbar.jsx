import { Moon, Package, Sun } from 'lucide-react';
import { useCallback, useContext, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import { ThemeContext } from '../../context/ThemeContext.jsx';
import CardNav, { sanitizeNavUrl } from '../ui/CardNav.jsx';
import { UserAvatar } from '../ui/UserAvatar.jsx';

function RouterLink({ href, ...props }) {
  const safeHref = sanitizeNavUrl(href);
  if (/^(mailto:|https?:\/\/|#)/i.test(safeHref)) {
    return <a href={safeHref} {...props} />;
  }
  return <Link to={safeHref} {...props} />;
}

export function Navbar({ floating = false }) {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { totalItems } = useCart();
  const themeCtx = useContext(ThemeContext);
  const isDark = themeCtx?.isDark ?? false;
  const toggleTheme = themeCtx?.toggleTheme ?? (() => {});

  const handleLogout = useCallback(async () => {
    try {
      await logout();
      toast.success('Signed out');
    } catch {
      toast.error('Server logout failed; local session cleared.');
    }
  }, [logout]);

  const items = useMemo(() => {
    const storefrontCard = {
      label: 'Storefront',
      description: 'Browse catalog and stock availability.',
      bgColor: 'var(--nav-card-1-bg)',
      textColor: 'var(--nav-card-1-ink)',
      links: [
        { label: 'Home', href: '/' },
        { label: 'Products', href: '/products' },
        { label: `Cart (${totalItems})`, href: '/cart' },
      ],
    };

    if (!isAuthenticated) {
      return [
        storefrontCard,
        {
          label: 'Account',
          description: 'Track customer orders and saved details.',
          bgColor: 'var(--nav-card-2-bg)',
          textColor: 'var(--nav-card-2-ink)',
          links: [
            { label: 'Sign In', href: '/login' },
            { label: 'Register', href: '/register' },
          ],
        },
        {
          label: 'Support',
          description: 'Account verification and password recovery.',
          bgColor: 'var(--nav-card-3-bg)',
          textColor: 'var(--nav-card-3-ink)',
          links: [
            { label: 'Reset Password', href: '/forgot-password' },
            { label: 'Verify Email', href: '/verify-email' },
          ],
        },
      ];
    }

    const accountCard = {
      label: 'My Workspace',
      description: `Signed in as ${user?.name || 'Customer'}`,
      bgColor: 'var(--nav-card-2-bg)',
      textColor: 'var(--nav-card-2-ink)',
      links: [
        { label: 'Dashboard', href: '/dashboard' },
        { label: 'Order History', href: '/orders' },
        { label: 'Profile & Security', href: '/profile' },
      ],
    };

    if (isAdmin) {
      return [
        storefrontCard,
        accountCard,
        {
          label: 'Admin Console',
          description: 'Manage inventory, categories, orders, and users.',
          bgColor: 'var(--nav-card-3-bg)',
          textColor: 'var(--nav-card-3-ink)',
          links: [
            { label: 'Admin Dashboard', href: '/admin' },
            { label: 'Manage Products', href: '/admin/products' },
            { label: 'Manage Orders', href: '/admin/orders' },
            { label: 'Logout', onClick: handleLogout },
          ],
        },
      ];
    }

    return [
      storefrontCard,
      accountCard,
      {
        label: 'Session',
        description: 'Checkout items or end your active session.',
        bgColor: 'var(--nav-card-session-bg)',
        textColor: 'var(--nav-card-session-ink)',
        links: [
          { label: `Shopping Cart (${totalItems})`, href: '/cart' },
          { label: 'Account Security', href: '/profile' },
          { label: 'Logout', onClick: handleLogout },
        ],
      },
    ];
  }, [isAuthenticated, isAdmin, user?.name, totalItems, handleLogout]);

  const cta = useMemo(() => {
    if (isAuthenticated || totalItems > 0) {
      return {
        label: `Cart (${totalItems})`,
        href: '/cart',
      };
    }
    return {
      label: 'Sign in',
      href: '/login',
    };
  }, [isAuthenticated, totalItems]);

  const rightSlot = (
    <>
      {isAuthenticated && user?.name && (
        <span
          data-testid="navbar-user-badge"
          className="hidden min-[440px]:inline-flex max-w-32 sm:max-w-40 items-center gap-1.5 truncate rounded-full border border-border bg-surface-muted py-0.5 pr-2.5 pl-1 text-xs text-ink"
        >
          <UserAvatar user={user} size="xs" />
          <span className="truncate">{user.name}</span>
        </span>
      )}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        aria-pressed={isDark}
        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[calc(var(--cn-radius)-var(--cn-inset))] border border-border bg-surface text-ink transition-colors hover:bg-surface-muted"
      >
        {isDark ? (
          <Sun className="h-4 w-4 text-accent" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4 text-primary" aria-hidden="true" />
        )}
      </button>
    </>
  );

  return (
    <header
      className={
        floating
          ? 'fixed top-0 right-0 left-0 z-40 px-4 pt-3 sm:px-6'
          : 'sticky top-0 z-40 px-4 pt-3 sm:px-6'
      }
    >
      <CardNav
        logo={
          <span className="inline-flex items-center gap-2 text-2xl font-normal text-primary">
            <Package className="h-5 w-5" aria-hidden="true" />
            <span>STOW</span>
          </span>
        }
        logoAlt="STOW Home"
        logoHref="/"
        items={items}
        cta={cta}
        rightSlot={rightSlot}
        theme={isDark ? 'dark' : 'brand'}
        surface="glass"
        openOn="click"
        cardEffect="rise"
        linkComponent={RouterLink}
        ariaLabel="Primary navigation"
      />
    </header>
  );
}
