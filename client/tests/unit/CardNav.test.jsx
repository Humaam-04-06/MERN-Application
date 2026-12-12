import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Link } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import CardNav, { sanitizeNavUrl } from '../../src/components/ui/CardNav.jsx';

const RouterLink = ({ href, ...props }) => <Link to={href} {...props} />;

const SAMPLE_ITEMS = [
  {
    label: 'Catalog',
    description: 'Browse items.',
    bgColor: 'var(--palette-desert-sand)',
    textColor: 'var(--palette-ink)',
    links: [
      { label: 'Home', href: '/' },
      { label: 'Products', href: '/products' },
    ],
  },
  {
    label: 'Session',
    description: 'Account actions.',
    links: [{ label: 'Sign Out Action', onClick: vi.fn() }],
  },
];

describe('CardNav (unit)', () => {
  it('toggles open/closed state on Menu click, closes on Escape, and closes on link click', () => {
    const onLinkClick = vi.fn();
    render(
      <MemoryRouter>
        <CardNav
          logo={<span>SmartStock</span>}
          logoAlt="SmartStock Home"
          logoHref="/"
          items={SAMPLE_ITEMS}
          cta={{ label: 'Cart (2)', href: '/cart' }}
          theme="brand"
          linkComponent={RouterLink}
          onLinkClick={onLinkClick}
        />
      </MemoryRouter>
    );

    const toggle = screen.getByRole('button', { name: /menu/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const productsLink = screen.getByRole('link', { name: /products/i });
    expect(productsLink).toHaveAttribute('href', '/products');

    fireEvent.click(productsLink);
    expect(onLinkClick).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('invokes item action button onClick handler and closes the menu', () => {
    const actionSpy = vi.fn();
    const items = [
      {
        label: 'Actions',
        links: [{ label: 'Run Action', onClick: actionSpy }],
      },
    ];

    render(
      <MemoryRouter>
        <CardNav
          logo={<span>SmartStock</span>}
          logoHref="/"
          items={items}
          linkComponent={RouterLink}
        />
      </MemoryRouter>
    );

    const toggle = screen.getByRole('button', { name: /menu/i });
    fireEvent.click(toggle);

    const actionButton = screen.getByRole('button', { name: /run action/i });
    fireEvent.click(actionButton);

    expect(actionSpy).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('sanitizes dangerous href and logo URLs against javascript:/data: XSS schemes', () => {
    expect(sanitizeNavUrl('/products')).toBe('/products');
    expect(sanitizeNavUrl('mailto:help@smartstock.local')).toBe('mailto:help@smartstock.local');
    expect(sanitizeNavUrl('https://example.com/docs')).toBe('https://example.com/docs');
    expect(sanitizeNavUrl('javascript:alert(1)')).toBe('#');
    expect(sanitizeNavUrl('  JaVaScRiPt:alert(1) ')).toBe('#');
    expect(sanitizeNavUrl('data:text/html,<script>alert(1)</script>')).toBe('#');

    render(
      <MemoryRouter>
        <CardNav
          logo={<span>SmartStock</span>}
          logoHref="javascript:alert(1)"
          items={[
            {
              label: 'Untrusted',
              links: [{ label: 'Bad Link', href: 'javascript:alert(document.cookie)' }],
            },
          ]}
          cta={{ label: 'Bad CTA', href: 'data:text/html,xss' }}
        />
      </MemoryRouter>
    );

    const toggle = screen.getByRole('button', { name: /menu/i });
    fireEvent.click(toggle);

    expect(screen.getByRole('link', { name: /bad link/i })).toHaveAttribute('href', '#');
    expect(screen.getByRole('link', { name: /bad cta/i })).toHaveAttribute('href', '#');
    expect(screen.getByRole('link', { name: /logo/i })).toHaveAttribute('href', '#');
  });

  it('handles dynamic shrinking of items without stale card refs', () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <CardNav
          logo={<span>SmartStock</span>}
          logoHref="/"
          items={SAMPLE_ITEMS}
          linkComponent={RouterLink}
        />
      </MemoryRouter>
    );

    expect(container.querySelectorAll('.card-nav__card')).toHaveLength(2);

    rerender(
      <MemoryRouter>
        <CardNav
          logo={<span>SmartStock</span>}
          logoHref="/"
          items={[SAMPLE_ITEMS[0]]}
          linkComponent={RouterLink}
        />
      </MemoryRouter>
    );

    expect(container.querySelectorAll('.card-nav__card')).toHaveLength(1);
    expect(container.querySelector('.card-nav__panel')).toHaveAttribute('data-lenis-prevent');
  });

  it('guards narrow mobile CTA with inert while menu is closed', () => {
    render(
      <MemoryRouter>
        <CardNav
          logo={<span>STOW</span>}
          logoHref="/"
          items={SAMPLE_ITEMS}
          cta={{ label: 'Sign in', href: '/login' }}
          linkComponent={RouterLink}
        />
      </MemoryRouter>
    );

    const content = document.querySelector('.card-nav__content');
    expect(content).toHaveAttribute('aria-hidden', 'true');
    const narrowCtaWrap = content.querySelector('[data-narrow-cta]');
    expect(narrowCtaWrap).toHaveAttribute('inert');

    fireEvent.click(screen.getByRole('button', { name: /menu/i }));
    expect(narrowCtaWrap).not.toHaveAttribute('inert');
  });
});
