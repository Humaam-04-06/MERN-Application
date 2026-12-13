import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Shuffle from '../../src/components/ui/Shuffle.jsx';

const originalMatchMedia = window.matchMedia;

describe('Shuffle (unit)', () => {
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('renders immediately in visible ready state and calls onShuffleComplete under prefers-reduced-motion', () => {
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const onComplete = vi.fn();

    render(
      <Shuffle
        text="STOW DEPOT"
        tag="span"
        textAlign="center"
        className="depot-word-text"
        respectReducedMotion={true}
        onShuffleComplete={onComplete}
      />
    );

    const el = screen.getByText('STOW DEPOT');
    expect(el.tagName).toBe('SPAN');
    expect(el).toHaveClass('shuffle-parent', 'is-ready', 'depot-word-text');
    expect(el).toHaveStyle({ textAlign: 'center' });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
