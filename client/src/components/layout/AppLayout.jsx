import { lazy, Suspense, useContext, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ThemeContext } from '../../context/ThemeContext.jsx';
import { OAuthAvatarModal } from '../account/OAuthAvatarModal.jsx';
import { Navbar } from './Navbar.jsx';

const SiteFooter = lazy(() =>
  import('./SiteFooter.jsx').then((m) => ({ default: m.SiteFooter }))
);

const FULL_BLEED_PATHS = new Set([
  '/',
  '/login',
  '/register',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
]);

const PORTAL_PREFIXES = ['/dashboard', '/orders', '/profile', '/admin'];

export function AppLayout() {
  const themeCtx = useContext(ThemeContext);
  const toastTheme = themeCtx?.theme ?? 'light';
  const { pathname, search } = useLocation();
  const isPortal = PORTAL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isFullBleed = FULL_BLEED_PATHS.has(pathname) || isPortal;

  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, [pathname, search]);

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-ink"
      >
        Skip to main content
      </a>

      {!isPortal && <Navbar floating={isFullBleed} />}

      <main
        id="main-content"
        className={
          isPortal
            ? 'flex min-h-screen w-full flex-1 flex-col'
            : isFullBleed
              ? 'w-full flex-1'
              : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6'
        }
      >
        <Outlet />
      </main>

      {!isPortal && (
        <Suspense
          fallback={
            <footer
              aria-label="Site footer loading"
              className="min-h-[600px] border-t border-border bg-bg"
            />
          }
        >
          <SiteFooter />
        </Suspense>
      )}

      <OAuthAvatarModal />
      <Toaster richColors position="top-right" theme={toastTheme} />
    </div>
  );
}
