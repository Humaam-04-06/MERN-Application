import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SERVICES_VIDEO_1080P,
  SERVICES_VIDEO_720P,
  SERVICES_VIDEO_POSTER,
  ServicesScrollSection,
  shouldEnableRecorder,
} from '../../src/components/home/ServicesScrollSection.jsx';

const originalInnerWidth = window.innerWidth;
const originalMatchMedia = window.matchMedia;

function setViewport(width, reducedMotion = false) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  });
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

describe('ServicesScrollSection (unit)', () => {
  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    });
    window.matchMedia = originalMatchMedia;
  });

  it('renders STOW-specific copy, five capability cards, giant backdrop text, readout, and catalog CTA', () => {
    setViewport(1440, false);

    render(
      <MemoryRouter>
        <ServicesScrollSection />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { level: 2, name: /every item your stockroom moves/i })
    ).toBeInTheDocument();
    expect(screen.getByText('STOW SERVICES')).toBeInTheDocument();
    expect(screen.getByText('Live Stock Control')).toBeInTheDocument();
    expect(screen.getByText('Category Structure')).toBeInTheDocument();
    expect(screen.getByText('Verified Cart Checkout')).toBeInTheDocument();
    expect(screen.getByText('Order Lifecycle Tracking')).toBeInTheDocument();
    expect(screen.getByText('Automated SMTP Alerts')).toBeInTheDocument();

    expect(screen.getByTestId('services-speed-readout')).toHaveTextContent(/\d{2} KM\/H/);
    // CTA pill remains inert & hidden before the truck settles into place
    const pillLinkHidden = screen.getByRole('link', {
      name: /explore live catalog/i,
      hidden: true,
    });
    expect(pillLinkHidden).toHaveAttribute('href', '/products');
    expect(pillLinkHidden.closest('.svc-pill')).toHaveAttribute('aria-hidden', 'true');
  });

  it('selects 1080p vs 720p scrubbed video source cleanly with poster and without autoplay', () => {
    setViewport(1440, false);
    const { unmount } = render(
      <MemoryRouter>
        <ServicesScrollSection />
      </MemoryRouter>
    );

    const desktopVideo = screen.getByTestId('services-scroll-video');
    expect(desktopVideo).toHaveAttribute('src', SERVICES_VIDEO_1080P);
    expect(desktopVideo).toHaveAttribute('poster', SERVICES_VIDEO_POSTER);
    expect(desktopVideo).toHaveAttribute('preload', 'metadata');
    expect(desktopVideo.autoplay).toBe(false);
    expect(desktopVideo.muted).toBe(true);

    unmount();

    setViewport(820, false);
    const { unmount: unmountCompact } = render(
      <MemoryRouter>
        <ServicesScrollSection />
      </MemoryRouter>
    );
    const compactVideo = screen.getByTestId('services-scroll-video');
    expect(compactVideo).toHaveAttribute('src', SERVICES_VIDEO_720P);
    unmountCompact();

    const originalConn = navigator.connection;
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true, effectiveType: '4g' },
    });
    try {
      setViewport(1440, false);
      render(
        <MemoryRouter>
          <ServicesScrollSection />
        </MemoryRouter>
      );
      expect(screen.getByTestId('services-scroll-video')).toHaveAttribute(
        'src',
        SERVICES_VIDEO_720P
      );
    } finally {
      Object.defineProperty(navigator, 'connection', {
        configurable: true,
        value: originalConn,
      });
    }
  });

  it('renders reduced-motion settled state and calm fallback when video fails to load', () => {
    setViewport(1440, true);
    render(
      <MemoryRouter>
        <ServicesScrollSection />
      </MemoryRouter>
    );

    const scene = screen.getByTestId('services-scene');
    expect(scene.style.getPropertyValue('--ph')).toBe('1');
    expect(screen.getByRole('link', { name: /explore live catalog/i })).toHaveAttribute(
      'href',
      '/products'
    );

    const video = screen.getByTestId('services-scroll-video');
    fireEvent.error(video);
    expect(screen.getByTestId('services-video-fallback')).toBeInTheDocument();
  });

  it('gates ?rec=1 recorder mode strictly behind dev mode and re-measures via fonts.ready / ResizeObserver', () => {
    expect(shouldEnableRecorder('?rec=1', false)).toBe(false);
    expect(shouldEnableRecorder('?rec=1', true)).toBe(true);
    expect(shouldEnableRecorder('', true)).toBe(false);

    const observeSpy = vi.fn();
    const disconnectSpy = vi.fn();
    const OriginalResizeObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      observe = observeSpy;
      disconnect = disconnectSpy;
    };

    try {
      setViewport(1440, false);
      const { unmount } = render(
        <MemoryRouter>
          <ServicesScrollSection />
        </MemoryRouter>
      );
      expect(observeSpy).toHaveBeenCalled();
      unmount();
      expect(disconnectSpy).toHaveBeenCalled();
    } finally {
      globalThis.ResizeObserver = OriginalResizeObserver;
    }
  });
});
