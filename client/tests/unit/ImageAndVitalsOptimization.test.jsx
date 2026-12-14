import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProductImage } from '../../src/components/ui/ProductImage.jsx';
import { optimizeImageDelivery } from '../../src/lib/optimizeImage.js';
import { sanitizeImageUrl } from '../../src/lib/sanitizeUrl.js';
import { initWebVitals } from '../../src/lib/webVitals.js';

describe('Image delivery, Cloudinary transforms & Core Web Vitals (unit)', () => {
  it('builds WebP <picture> sources for local /catalog assets and optimizes Cloudinary URLs cleanly', () => {
    const localSources = optimizeImageDelivery('/catalog/olive-tote.jpg');
    expect(localSources).toEqual({
      sourceSrcSet: '/catalog/olive-tote.webp',
      sourceType: 'image/webp',
      fallbackSrc: '/catalog/olive-tote.jpg',
    });

    const cloudUrl = 'https://res.cloudinary.com/demo/image/upload/v172000/stow/crate.jpg';
    const cloudSources = optimizeImageDelivery(cloudUrl, { maxWidth: 800 });
    expect(cloudSources).toEqual({
      sourceSrcSet:
        'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_800,c_limit/v172000/stow/crate.jpg',
      sourceType: undefined,
      fallbackSrc: cloudUrl,
    });
    expect(optimizeImageDelivery('javascript:alert(1)')).toEqual({
      sourceSrcSet: '',
      sourceType: undefined,
      fallbackSrc: '',
    });

    const safeInlinePng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    expect(sanitizeImageUrl(safeInlinePng)).toBe(safeInlinePng);
    expect(sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toBe('');
    expect(sanitizeImageUrl('data:text/html,<script>alert(1)</script>')).toBe('');

    const { container } = render(
      <ProductImage imageUrl="/catalog/olive-tote.jpg" name="Olive Tote" />
    );
    const source = container.querySelector('picture source[type="image/webp"]');
    expect(source).toHaveAttribute('srcset', '/catalog/olive-tote.webp');
    const img = screen.getByRole('img', { name: 'Olive Tote' });
    expect(img).toHaveAttribute('src', '/catalog/olive-tote.jpg');
    expect(img).toHaveAttribute('loading', 'lazy');
  });

  it('registers Core Web Vitals observers safely without throwing', () => {
    const onMetric = vi.fn();
    expect(() => initWebVitals(onMetric)).not.toThrow();
  });
});
