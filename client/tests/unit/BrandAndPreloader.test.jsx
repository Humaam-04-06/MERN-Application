import { act, render, screen } from '@testing-library/react';
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SitePreloader } from '../../src/components/layout/SitePreloader.jsx';
import { StowBrandLogo, StowLogoMark } from '../../src/components/ui/StowBrandLogo.jsx';

describe('STOW brand logo, favicons, and SitePreloader (unit)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders custom geometric STOW crate emblem and brand wordmark', () => {
    render(<StowBrandLogo label="STOW" />);
    const mark = screen.getByTestId('stow-logo-mark');
    expect(mark.tagName.toLowerCase()).toBe('svg');
    expect(mark).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('STOW')).toBeInTheDocument();

    render(<StowLogoMark size={28} />);
    expect(screen.getAllByTestId('stow-logo-mark')).toHaveLength(2);
  });

  it('ships valid STOW SVG, PNG, ICO, and Apple touch favicons wired in index.html', async () => {
    const clientRoot = process.cwd();
    const indexHtml = await fs.readFile(path.join(clientRoot, 'index.html'), 'utf8');
    expect(indexHtml).toContain('href="/favicon.svg"');
    expect(indexHtml).toContain('href="/favicon-32x32.png"');
    expect(indexHtml).toContain('href="/apple-touch-icon.png"');
    expect(indexHtml).toContain('href="/favicon.ico"');
    expect(indexHtml).toContain('media="(prefers-color-scheme: light)"');
    expect(indexHtml).toContain('content="#3F612D"');
    expect(indexHtml).toContain('media="(prefers-color-scheme: dark)"');
    expect(indexHtml).toContain('content="#141D0F"');

    const [svgFavicon, png32, appleIcon, icoFile] = await Promise.all([
      fs.readFile(path.join(clientRoot, 'public', 'favicon.svg'), 'utf8'),
      fs.readFile(path.join(clientRoot, 'public', 'favicon-32x32.png')),
      fs.readFile(path.join(clientRoot, 'public', 'apple-touch-icon.png')),
      fs.readFile(path.join(clientRoot, 'public', 'favicon.ico')),
    ]);

    expect(svgFavicon).toContain('<svg');
    expect(svgFavicon).toContain('#3F612D');
    expect(png32.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    expect(appleIcon.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    expect(icoFile.length).toBeGreaterThan(100);
  });

  it('shows branded STOW preloader curtain cleanly, lifts on ready, and unmounts automatically', async () => {
    vi.useFakeTimers();
    const onDone = vi.fn();

    render(<SitePreloader minDurationMs={450} exitDurationMs={200} forceEnabled onComplete={onDone} />);

    const loader = screen.getByRole('status', { name: /loading stow/i });
    expect(loader).toBeInTheDocument();
    expect(loader).toHaveAttribute('data-state', 'active');
    expect(screen.getByTestId('stow-logo-mark')).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(460);
    });
    expect(loader).toHaveAttribute('data-state', 'exiting');

    await act(async () => {
      vi.advanceTimersByTime(220);
    });
    expect(screen.queryByRole('status', { name: /loading stow/i })).not.toBeInTheDocument();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('exits immediately without motion delay when prefers-reduced-motion is enabled', async () => {
    vi.useFakeTimers();
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((q) => ({
      matches: q.includes('prefers-reduced-motion'),
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    try {
      const onDone = vi.fn();
      render(<SitePreloader minDurationMs={600} exitDurationMs={300} forceEnabled onComplete={onDone} />);
      await act(async () => {
        vi.advanceTimersByTime(30);
      });
      expect(screen.queryByRole('status', { name: /loading stow/i })).not.toBeInTheDocument();
      expect(onDone).toHaveBeenCalledTimes(1);
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it('does not reset timers on inline onComplete re-renders and locks body scroll + sibling inert until exit', async () => {
    vi.useFakeTimers();
    document.body.style.overflow = 'auto';
    const firstDone = vi.fn();
    const secondDone = vi.fn();

    const { rerender, unmount } = render(
      <>
        <SitePreloader minDurationMs={400} exitDurationMs={200} forceEnabled onComplete={firstDone} />
        <div className="app-shell" data-testid="app-shell">
          <button type="button">Behind curtain</button>
        </div>
      </>
    );

    const shell = screen.getByTestId('app-shell');
    expect(document.body.style.overflow).toBe('hidden');
    expect(shell).toHaveAttribute('inert');

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    // Re-render with a fresh inline callback reference before minDurationMs elapses
    rerender(
      <>
        <SitePreloader minDurationMs={400} exitDurationMs={200} forceEnabled onComplete={() => secondDone()} />
        <div className="app-shell" data-testid="app-shell">
          <button type="button">Behind curtain</button>
        </div>
      </>
    );

    // Only 120ms + 220ms = 340ms needed since timers were NOT reset (total 640ms > 600ms)
    await act(async () => {
      vi.advanceTimersByTime(120);
    });
    expect(document.body.style.overflow).toBe('auto');
    expect(shell).not.toHaveAttribute('inert');

    await act(async () => {
      vi.advanceTimersByTime(220);
    });
    expect(screen.queryByRole('status', { name: /loading stow/i })).not.toBeInTheDocument();
    expect(firstDone).not.toHaveBeenCalled();
    expect(secondDone).toHaveBeenCalledTimes(1);

    unmount();
    document.body.style.overflow = '';
  });
});
