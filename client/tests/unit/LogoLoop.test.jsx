import { PackageOpenIcon, ShoppingCart01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LogoLoop } from '../../src/components/ui/LogoLoop.jsx';

describe('LogoLoop (unit)', () => {
  it('renders accessible region, single screen-reader primary list, and duplicate aria-hidden tracks', () => {
    const items = [
      {
        node: <HugeiconsIcon icon={PackageOpenIcon} size={24} />,
        title: 'Catalog',
        hoverColor: 'var(--color-primary)',
      },
      {
        node: <HugeiconsIcon icon={ShoppingCart01Icon} size={24} />,
        title: 'Cart',
      },
    ];

    const { container } = render(
      <LogoLoop logos={items} labels="inline" ariaLabel="STOW stockroom modules" />
    );

    const region = screen.getByRole('region', { name: 'STOW stockroom modules' });
    expect(region).toHaveClass('logoloop--horizontal');

    const visibleLists = screen.getAllByRole('list');
    expect(visibleLists).toHaveLength(1);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    const allTrackLists = container.querySelectorAll('.logoloop__list');
    expect(allTrackLists.length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector('.logoloop__list[aria-hidden="true"]')).toHaveAttribute('inert');
    expect(
      container.querySelector('[data-color]').style.getPropertyValue('--logoloop-item-color')
    ).toBe('var(--color-primary)');
  });

  it('supports vertical orientation, image sanitization, unsafe href blocking, and hover tips', () => {
    const imageItems = [
      {
        src: 'https://res.cloudinary.com/demo/image/upload/sample-crate.jpg',
        alt: 'Cedar Crate',
        title: 'Cedar Crate',
        href: 'javascript:alert(1)',
      },
    ];

    const { container } = render(
      <LogoLoop
        logos={imageItems}
        direction="up"
        labels="hover"
        fadeOut={false}
        ariaLabel="Vertical product loop"
      />
    );

    const region = screen.getByRole('region', { name: 'Vertical product loop' });
    expect(region).toHaveClass('logoloop--vertical');
    expect(screen.getByRole('img', { name: 'Cedar Crate' })).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/sample-crate.jpg'
    );
    expect(screen.queryByRole('link', { name: /cedar crate/i })).not.toBeInTheDocument();
    expect(container.querySelectorAll('.logoloop__tip').length).toBeGreaterThanOrEqual(1);
  });
});
