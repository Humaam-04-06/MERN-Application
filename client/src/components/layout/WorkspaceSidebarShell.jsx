import { IconArrowLeft } from '@tabler/icons-react';
import { Package } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.jsx';
import { Sidebar, SidebarBody, SidebarLink } from '../ui/sidebar.tsx';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function BrandWordmark({ open, label, href }) {
  return (
    <Link
      to={href}
      aria-label={`${label} Home`}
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
          {label}
        </motion.span>
      )}
    </Link>
  );
}

/** Shared Aceternity Sidebar shell themed in STOW Olive & Cream tokens for customer and admin portals. */
export function WorkspaceSidebarShell({
  brandLabel = 'STOW Desk',
  brandHref = '/',
  navAriaLabel = 'Workspace navigation',
  activePath = '/dashboard',
  navLinks = [],
  footerHref = '/profile',
  footerFallbackName = 'Member',
  children,
}) {
  const auth = useAuth();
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

  const fullLinks = [
    ...navLinks,
    {
      label: signingOut ? 'Signing out...' : 'Sign out',
      href: '#',
      onClick: handleLogout,
      icon: <IconArrowLeft className="h-5 w-5 shrink-0 text-danger" aria-hidden="true" />,
    },
  ];

  const displayName = auth.user?.name || footerFallbackName;

  return (
    <div className="mx-auto flex min-h-[72vh] w-full flex-1 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface text-ink md:flex-row">
      <Sidebar open={open} setOpen={setOpen}>
        <SidebarBody className="justify-between gap-10 border-b border-border bg-surface-muted/65 dark:bg-surface-muted/65 md:border-b-0 md:border-r">
          <div className="flex flex-1 flex-col overflow-x-hidden overflow-y-auto">
            <BrandWordmark open={open} label={brandLabel} href={brandHref} />
            <nav aria-label={navAriaLabel} className="mt-8 flex flex-col gap-1.5">
              {fullLinks.map((link) => {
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
                href: footerHref,
                icon: (
                  <span
                    aria-hidden="true"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-ink"
                  >
                    {getInitials(displayName)}
                  </span>
                ),
              }}
              onClick={() => setOpen(false)}
              labelClassName="text-ink dark:text-ink font-medium"
            />
          </div>
        </SidebarBody>
      </Sidebar>

      <div className="flex flex-1 flex-col bg-bg/45 p-5 sm:p-8">{children}</div>
    </div>
  );
}
