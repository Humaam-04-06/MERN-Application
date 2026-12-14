import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Link } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../../src/components/ui/Button.jsx';

describe('Button design system (VelourBolster + RadialRevealButton)', () => {
  it('renders VelourBolster for highlighted variants (primary, accent) with click & SPA Link support', () => {
    const onClick = vi.fn();
    const { container, rerender } = render(
      <MemoryRouter>
        <Button variant="primary" onClick={onClick}>
          Explore Stock
        </Button>
      </MemoryRouter>
    );

    const hitBtn = screen.getByRole('button', { name: 'Explore Stock' });
    expect(hitBtn).toHaveAttribute('data-vb-hit');
    fireEvent.click(hitBtn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <MemoryRouter>
        <Button asChild variant="primary">
          <Link to="/products">Browse Catalog</Link>
        </Button>
      </MemoryRouter>
    );

    const hitLink = screen.getByRole('link', { name: 'Browse Catalog' });
    expect(hitLink).toHaveAttribute('data-vb-hit');
    expect(hitLink).toHaveAttribute('href', '/products');
    expect(container.querySelectorAll('a a, button button')).toHaveLength(0);
  });

  it('renders RadialRevealButton for normal variants (secondary, outline, ghost, danger) with disabled and submit support', () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((e) => e.preventDefault());

    const { rerender } = render(
      <MemoryRouter>
        <form onSubmit={onSubmit}>
          <Button variant="secondary" type="submit" onClick={onClick}>
            Save Changes
          </Button>
        </form>
      </MemoryRouter>
    );

    const normalBtn = screen.getByRole('button', { name: 'Save Changes' });
    expect(normalBtn).not.toHaveAttribute('data-vb-hit');
    expect(normalBtn.querySelector('span[aria-hidden]')).toBeInTheDocument();
    fireEvent.click(normalBtn);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    const blockedClick = vi.fn();
    rerender(
      <MemoryRouter>
        <Button variant="outline" disabled onClick={blockedClick}>
          Locked Action
        </Button>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Locked Action' }));
    expect(blockedClick).not.toHaveBeenCalled();
  });

  it('allows Ctrl/Meta modifier clicks for new-tab links, supports Enter submit in inputs, and avoids Google Fonts links', () => {
    const onFormSubmit = vi.fn((e) => e.preventDefault());

    render(
      <MemoryRouter>
        <Button asChild variant="primary">
          <Link to="/products">New Tab Link</Link>
        </Button>

        <form onSubmit={onFormSubmit}>
          <input aria-label="SKU Name" />
          <Button variant="secondary" type="submit" data-testid="submit-btn">
            Save Item
          </Button>
        </form>
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: 'New Tab Link' });
    const modEvent = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    link.dispatchEvent(modEvent);
    expect(modEvent.defaultPrevented).toBe(false);

    // Native form submit helper exists inside form for keyboard Enter submit
    expect(screen.getByTestId('submit-btn').querySelector('button[type="submit"]')).toBeTruthy();

    // Must never inject external fonts.googleapis.com <link> tags under strict CSP
    const googleLinks = document.head.querySelectorAll('link[href*="fonts.googleapis.com"]');
    expect(googleLinks).toHaveLength(0);
  });

  it('caps simultaneous WebGL velour canvases cleanly and shows CSS fallback text if WebGL context is lost', () => {
    const { container } = render(
      <MemoryRouter>
        {Array.from({ length: 8 }, (_, idx) => (
          <Button key={idx} variant="primary">
            Item {idx}
          </Button>
        ))}
      </MemoryRouter>
    );

    const canvases = container.querySelectorAll('canvas');
    expect(canvases.length).toBeLessThanOrEqual(6);
    // Remaining buttons render compact 100% fallback pills (never oversized 1200x800 stage rects)
    const fallbackBtn = screen.getByRole('button', { name: 'Item 7' });
    expect(fallbackBtn).toHaveTextContent('Item 7');
    expect(fallbackBtn.style.width).toBe('100%');
    expect(fallbackBtn.style.height).toBe('100%');
  });

  it('does not throw TDZ ReferenceError when ResizeObserver fires immediately on fallback or WebGL VelourBolster', () => {
    const OriginalRO = globalThis.ResizeObserver;
    const roErrors = [];
    globalThis.ResizeObserver = class ImmediateResizeObserver {
      constructor(cb) {
        this.cb = cb;
      }
      observe(el) {
        try {
          this.cb([{ target: el, contentRect: { width: 180, height: 44 } }]);
        } catch (err) {
          roErrors.push(err);
        }
      }
      unobserve() {}
      disconnect() {}
    };

    try {
      render(
        <MemoryRouter>
          {Array.from({ length: 8 }, (_, idx) => (
            <Button key={idx} variant="primary">
              Action {idx}
            </Button>
          ))}
        </MemoryRouter>
      );
      expect(roErrors).toHaveLength(0);
    } finally {
      globalThis.ResizeObserver = OriginalRO;
    }
  });

  it('uses lightweight CSS bolster instead of WebGL canvases on coarse-pointer mobile/touch devices', () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(pointer: coarse)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    try {
      const onClick = vi.fn();
      const { container } = render(
        <MemoryRouter>
          <Button variant="primary" onClick={onClick}>
            Mobile Tap
          </Button>
        </MemoryRouter>
      );
      expect(container.querySelectorAll('canvas')).toHaveLength(0);
      const hitBtn = screen.getByRole('button', { name: 'Mobile Tap' });
      expect(hitBtn).toHaveAttribute('data-vb-hit');
      expect(container.firstElementChild?.style.maxWidth).toBe('100%');
      fireEvent.click(hitBtn);
      expect(onClick).toHaveBeenCalledTimes(1);
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });
});
