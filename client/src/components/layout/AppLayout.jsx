import { useContext, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ThemeContext } from '../../context/ThemeContext.jsx';
import { Navbar } from './Navbar.jsx';

export function AppLayout() {
  const themeCtx = useContext(ThemeContext);
  const toastTheme = themeCtx?.theme ?? 'light';
  const { pathname } = useLocation();
  const isFullBleed = pathname === '/';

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

      <footer className="border-t border-border bg-surface-muted/60">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-sm text-ink-muted sm:flex-row sm:px-6">
          <span className="font-display text-base text-ink">
            STOW Inventory &amp; Orders
          </span>
          <span>MERN Stack Order &amp; Inventory Platform</span>
        </div>
      </footer>

      <Toaster richColors position="top-right" theme={toastTheme} />
    </div>
  );
}
