import { Menu, Package, ShoppingCart, User, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import { Button } from '../ui/Button.jsx';

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { totalItems } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);

  const linkClass = ({ isActive }) =>
    `rounded-[var(--radius-sm)] px-3 py-1.5 text-base transition-colors ${
      isActive ? 'bg-primary text-primary-ink' : 'text-ink hover:bg-surface-muted'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2 font-display text-2xl text-primary"
        >
          <Package className="h-6 w-6" aria-hidden="true" />
          <span>SmartStock</span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
          <NavLink to="/products" className={linkClass}>
            Products
          </NavLink>
          {isAuthenticated && (
            <>
              <NavLink to="/dashboard" className={linkClass}>
                Dashboard
              </NavLink>
              <NavLink to="/orders" className={linkClass}>
                Orders
              </NavLink>
              <NavLink to="/profile" className={linkClass}>
                Profile
              </NavLink>
            </>
          )}
          {isAdmin && (
            <NavLink to="/admin" className={linkClass}>
              Admin
            </NavLink>
          )}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Button asChild variant="outline" size="sm">
            <Link to="/cart" aria-label={`Shopping cart with ${totalItems} items`}>
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              <span>Cart ({totalItems})</span>
            </Link>
          </Button>

          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-sm text-ink">
                <User className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{user.name}</span>
              </span>
              <Button variant="secondary" size="sm" onClick={logout}>
                Logout
              </Button>
            </div>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link to="/login">Sign in</Link>
              </Button>
              <Button asChild variant="primary" size="sm">
                <Link to="/register">Register</Link>
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-md p-2 text-ink hover:bg-surface-muted md:hidden"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-border bg-surface px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            <NavLink to="/" end className={linkClass} onClick={() => setMenuOpen(false)}>
              Home
            </NavLink>
            <NavLink to="/products" className={linkClass} onClick={() => setMenuOpen(false)}>
              Products
            </NavLink>
            <NavLink to="/cart" className={linkClass} onClick={() => setMenuOpen(false)}>
              Cart ({totalItems})
            </NavLink>
            {isAuthenticated ? (
              <>
                <NavLink to="/dashboard" className={linkClass} onClick={() => setMenuOpen(false)}>
                  Dashboard
                </NavLink>
                <NavLink to="/orders" className={linkClass} onClick={() => setMenuOpen(false)}>
                  Orders
                </NavLink>
                <NavLink to="/profile" className={linkClass} onClick={() => setMenuOpen(false)}>
                  Profile
                </NavLink>
                {isAdmin && (
                  <NavLink to="/admin" className={linkClass} onClick={() => setMenuOpen(false)}>
                    Admin
                  </NavLink>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-2"
                  onClick={async () => {
                    await logout();
                    setMenuOpen(false);
                  }}
                >
                  Logout
                </Button>
              </>
            ) : (
              <div className="mt-2 flex gap-2">
                <Button asChild variant="outline" size="sm" className="flex-1">
                  <Link to="/login" onClick={() => setMenuOpen(false)}>
                    Sign in
                  </Link>
                </Button>
                <Button asChild variant="primary" size="sm" className="flex-1">
                  <Link to="/register" onClick={() => setMenuOpen(false)}>
                    Register
                  </Link>
                </Button>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
