import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import InfiniteMenu, { parseCssColorToRgb01 } from '../../src/components/ui/InfiniteMenu.jsx';

const SAMPLE_ITEMS = [
  {
    image: '/img/stockroom.jpg',
    link: '/products',
    title: 'Live Stockroom',
    description: 'Real-time inventory counts across every aisle.',
  },
  {
    image: '/img/dispatch.jpg',
    link: '/orders',
    title: 'Order Dispatch',
    description: 'Seamless fulfillment from cart to doorstep.',
  },
];

describe('InfiniteMenu (unit)', () => {
  it('renders cleanly with visible active info even when WebGL2 is unavailable', () => {
    const onItemClick = vi.fn();
    render(
      <InfiniteMenu
        items={SAMPLE_ITEMS}
        theme="light"
        accentColor="#3F612D"
        onItemClick={onItemClick}
      />
    );

    const group = screen.getByRole('group', { name: 'Live Stockroom' });
    expect(group).toBeInTheDocument();

    const info = document.querySelector('.infinite-menu__info');
    expect(info).toHaveAttribute('data-moving', 'false');
    expect(screen.getByRole('heading', { level: 2, name: 'Live Stockroom' })).toBeInTheDocument();

    const link = screen.getByRole('link', { name: /open live stockroom/i });
    expect(link).toHaveAttribute('href', '/products');

    fireEvent.click(link);
    expect(onItemClick).toHaveBeenCalledWith(SAMPLE_ITEMS[0], 0);
  });

  it('cycles active items via keyboard arrows in fallback mode and sanitizes dangerous links', () => {
    const onItemClick = vi.fn();
    const items = [
      { image: '/a.jpg', title: 'First Tile', description: 'One', link: 'javascript:alert(1)' },
      { image: '/b.jpg', title: 'Second Tile', description: 'Two', link: '/orders' },
    ];

    render(<InfiniteMenu items={items} onItemClick={onItemClick} />);

    const link = screen.getByRole('link', { name: /open first tile/i });
    expect(link).toHaveAttribute('href', '#');

    const group = screen.getByRole('group', { name: 'First Tile' });
    fireEvent.keyDown(group, { key: 'ArrowRight' });

    expect(screen.getByRole('heading', { level: 2, name: 'Second Tile' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open second tile/i })).toHaveAttribute('href', '/orders');
  });

  it('provides accessible Prev/Next buttons and parses CSS hex/rgb color tokens accurately', () => {
    const rgbFromHex = parseCssColorToRgb01('#FEFADC');
    expect(rgbFromHex[0]).toBeCloseTo(254 / 255, 2);
    expect(rgbFromHex[1]).toBeCloseTo(250 / 255, 2);
    expect(rgbFromHex[2]).toBeCloseTo(220 / 255, 2);

    const rgbFromFn = parseCssColorToRgb01('rgb(20, 29, 15)');
    expect(rgbFromFn[0]).toBeCloseTo(20 / 255, 2);
    expect(rgbFromFn[1]).toBeCloseTo(29 / 255, 2);
    expect(rgbFromFn[2]).toBeCloseTo(15 / 255, 2);

    render(<InfiniteMenu items={SAMPLE_ITEMS} theme="light" />);

    expect(screen.getByRole('heading', { level: 2, name: 'Live Stockroom' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /next item/i }));
    expect(screen.getByRole('heading', { level: 2, name: 'Order Dispatch' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /previous item/i }));
    expect(screen.getByRole('heading', { level: 2, name: 'Live Stockroom' })).toBeInTheDocument();
  });
});
