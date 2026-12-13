import { Link } from 'react-router-dom';

const FOOTER_GROUPS = [
  {
    heading: 'Storefront',
    links: [
      { label: 'All Products', to: '/products' },
      { label: 'Categories', to: '/products?view=categories' },
      { label: 'Shopping Cart', to: '/cart' },
    ],
  },
  {
    heading: 'Customer',
    links: [
      { label: 'Order History', to: '/orders' },
      { label: 'User Account', to: '/profile' },
      { label: 'Sign In', to: '/login' },
      { label: 'Register', to: '/register' },
    ],
  },
  {
    heading: 'Operations',
    links: [
      { label: 'Dashboard', to: '/dashboard' },
      { label: 'Admin Panel', to: '/admin' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer aria-label="Site footer" className="w-full border-t border-border bg-surface text-ink">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-5 py-12 sm:px-8 md:grid-cols-12">
        <div className="space-y-2 md:col-span-5">
          <p className="font-display text-2xl text-primary">STOW Inventory</p>
          <p className="max-w-sm text-sm text-ink-muted">
            Centralized catalog, order fulfillment, and SMTP status tracking across customer and admin panels.
          </p>
        </div>

        <nav aria-label="Footer navigation" className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
          {FOOTER_GROUPS.map((group) => (
            <div key={group.heading} className="space-y-3">
              <p className="text-sm text-ink">{group.heading}</p>
              <ul className="space-y-2">
                {group.links.map((item) => (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      className="text-sm text-ink-muted transition-colors duration-150 hover:text-primary"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-5 py-4 text-xs text-ink-muted sm:flex-row sm:items-center sm:px-8">
          <span>STOW Inventory &amp; Orders</span>
          <span>Smart Inventory &amp; Order Management System</span>
        </div>
      </div>
    </footer>
  );
}
