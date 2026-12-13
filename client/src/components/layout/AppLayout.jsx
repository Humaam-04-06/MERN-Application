import { useContext, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ThemeContext } from '../../context/ThemeContext.jsx';
import { Navbar } from './Navbar.jsx';
import { SiteFooter } from './SiteFooter.jsx';

const FULL_BLEED_PATHS = new Set([
  '/',
  '/login',
  '/register',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
]);

export function AppLayout() {
  const themeCtx = useContext(ThemeContext);
  const toastTheme = themeCtx?.theme ?? 'light';
  const { pathname } = useLocation();
  const isFullBleed = FULL_BLEED_PATHS.has(pathname);

  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-ink"
      >
        Skip to main content
      </a>

      <Navbar floating={isFullBleed} />

      <main
        id="main-content"
        className={
          isFullBleed
            ? 'w-full flex-1'
            : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6'
        }
      >
        <Outlet />
      </main>

      <SiteFooter />

      <Toaster richColors position="top-right" theme={toastTheme} />
    </div>
  );
}
