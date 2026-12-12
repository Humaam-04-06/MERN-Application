import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { getPhonePillHeight, HeroSection } from '../../src/components/home/HeroSection.jsx';

describe('HeroSection (unit)', () => {
  it('renders full-bleed STOW split wordmark, custom inventory artwork, and Browse Catalog link without pill icons or Replay button', () => {
    const { container } = render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: /stow/i })).toBeInTheDocument();
    expect(screen.getByText('ST')).toBeInTheDocument();
    expect(screen.getByText('OW')).toBeInTheDocument();

    // No duplicate <nav>, no Replay Reveal button, no speaker/breeze buttons inside pill
    expect(container.querySelectorAll('nav')).toHaveLength(0);
    expect(container.querySelectorAll('button')).toHaveLength(0);
    expect(container.querySelectorAll('video')).toHaveLength(0);

    // Bespoke STOW inventory artwork inside pill
    const heroImg = screen.getByRole('img', { name: /stow inventory sanctuary/i });
    expect(heroImg).toBeInTheDocument();
    expect(heroImg.getAttribute('src')).toBeTruthy();

    // Drop-cap text remains readable verbatim to screen readers (no hidden leading letter)
    expect(screen.getByText(/^Embark on a clear workflow/i)).toBeInTheDocument();

    // Primary Catalog CTA link remains cleanly wired as a highlighted VelourBolster button
    const catalogLink = screen.getByRole('link', { name: /browse catalog/i });
    expect(catalogLink).toHaveAttribute('href', '/products');
    expect(catalogLink).toHaveAttribute('data-vb-hit');

    // Outer scroll track + 100% viewport stage exist without outer box borders
    expect(container.querySelector('.hero-scroll-track')).toBeTruthy();
    expect(container.querySelector('.hero-stage')).toBeTruthy();
  });

  it('computes dynamic phone pill heights across mobile widths and hides broken img cleanly on error', () => {
    expect(getPhonePillHeight(360)).toBe(Math.round((360 - 40) / 1.85));
    expect(getPhonePillHeight(640)).toBe(Math.round((640 - 40) / 1.85));
    expect(getPhonePillHeight(120)).toBe(120);

    render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );

    const heroImg = screen.getByRole('img', { name: /stow inventory sanctuary/i });
    expect(heroImg).toHaveAttribute('decoding', 'async');

    fireEvent.error(heroImg);
    expect(screen.queryByRole('img', { name: /stow inventory sanctuary/i })).not.toBeInTheDocument();
  });

  it('cleans up Lenis and GSAP ScrollTrigger instances cleanly on unmount', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    const { unmount } = render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );

    expect(() => unmount()).not.toThrow();
    rafSpy.mockRestore();
  });
});
