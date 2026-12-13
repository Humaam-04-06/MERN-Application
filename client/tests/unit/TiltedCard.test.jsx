import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductTiltedCard } from '../../src/components/ui/ProductTiltedCard.jsx';
import TiltedCard, { TiltedCardLayer } from '../../src/components/ui/TiltedCard.jsx';

describe('TiltedCard (unit)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders image, glare RGB, tooltip caption, and TiltedCardLayer depth variable', () => {
    const { container } = render(
      <TiltedCard
        imageSrc="/catalog/olive-tote.jpg"
        altText="Modular Olive Tote Bin"
        captionText="Olive Tote — $34.00"
        glareColor="#fefadc"
        intro={false}
      >
        <TiltedCardLayer depth={30}>
          <span>Storage</span>
        </TiltedCardLayer>
      </TiltedCard>
    );

    const img = screen.getByRole('img', { name: 'Modular Olive Tote Bin' });
    expect(img).toHaveAttribute('src', '/catalog/olive-tote.jpg');

    const layer = container.querySelector('.tilted-card__layer');
    expect(layer.style.getPropertyValue('--tc-depth')).toBe('30');

    const body = container.querySelector('.tilted-card__body');
    expect(body.style.getPropertyValue('--tc-glare-rgb')).toBe('254, 250, 220');
    expect(screen.getByText('Olive Tote — $34.00')).toBeInTheDocument();
  });

  it('uses an isolated native trigger button and toggles inert/aria-hidden between front and back faces', () => {
    const onFlip = vi.fn();
    const { container } = render(
      <TiltedCard
        imageSrc="/catalog/platform-cart.jpg"
        altText="Compact Steel Platform Cart"
        captionText="Flip for specs"
        backContent={
          <div>
            <p>Load rating 300 lb</p>
            <button type="button">Copy SKU</button>
          </div>
        }
        onFlip={onFlip}
        intro={false}
      />
    );

    const figure = container.querySelector('figure');
    expect(figure).not.toHaveAttribute('role', 'button');

    const cardBtn = screen.getByRole('button', { name: /flip for specs/i });
    expect(cardBtn.tagName).toBe('BUTTON');
    expect(cardBtn).toHaveAttribute('aria-pressed', 'false');
    expect(cardBtn.children.length).toBe(0);

    const frontFace = container.querySelector('.tilted-card__front');
    const backFace = container.querySelector('.tilted-card__back');
    const isInert = (el) => el.hasAttribute('inert') || Boolean(el.inert);
    expect(frontFace).not.toHaveAttribute('aria-hidden', 'true');
    expect(isInert(frontFace)).toBe(false);
    expect(backFace).toHaveAttribute('aria-hidden', 'true');
    expect(isInert(backFace)).toBe(true);

    fireEvent.click(cardBtn);
    expect(cardBtn).toHaveAttribute('aria-pressed', 'true');
    expect(onFlip).toHaveBeenCalledWith(true);
    expect(frontFace).toHaveAttribute('aria-hidden', 'true');
    expect(isInert(frontFace)).toBe(true);
    expect(backFace).not.toHaveAttribute('aria-hidden', 'true');
    expect(isInert(backFace)).toBe(false);

    fireEvent.keyDown(cardBtn, { key: 'Enter' });
    expect(cardBtn).toHaveAttribute('aria-pressed', 'false');
    expect(onFlip).toHaveBeenLastCalledWith(false);
    expect(isInert(backFace)).toBe(true);
  });

  it('does not attach global window pointermove or deviceorientation listeners on desktop unless trackWindow is enabled', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    const { unmount } = render(
      <TiltedCard imageSrc="/catalog/olive-tote.jpg" altText="Tote" intro={false} />
    );

    const boundEvents = addSpy.mock.calls.map(([type]) => type);
    expect(boundEvents).not.toContain('pointermove');
    expect(boundEvents).not.toContain('deviceorientation');
    expect(boundEvents).not.toContain('pointerup');
    unmount();

    addSpy.mockClear();
    removeSpy.mockClear();

    const { unmount: unmountTracked } = render(
      <TiltedCard imageSrc="/catalog/olive-tote.jpg" altText="Tote" trackWindow intro={false} />
    );
    expect(addSpy.mock.calls.map(([type]) => type)).toContain('pointermove');
    unmountTracked();
    expect(removeSpy.mock.calls.map(([type]) => type)).toContain('pointermove');
  });

  it('skips requestAnimationFrame tilt spring loops when prefers-reduced-motion is reduce', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {
        return false;
      },
    }));
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);

    const { container } = render(
      <TiltedCard
        imageSrc="/catalog/olive-tote.jpg"
        altText="Reduced motion tote"
        captionText="Quiet card"
        backContent={<p>Static specs</p>}
      />
    );

    const figure = container.querySelector('figure');
    const body = container.querySelector('.tilted-card__body');
    fireEvent.pointerEnter(figure, { clientX: 40, clientY: 40, pointerType: 'mouse' });
    fireEvent.pointerMove(figure, { clientX: 80, clientY: 20, pointerType: 'mouse' });

    expect(rafSpy).not.toHaveBeenCalled();
    expect(body.style.transform).not.toContain('rotateX(');
    expect(body.style.getPropertyValue('--tc-glare')).toBe('0');

    const btn = screen.getByRole('button', { name: /quiet card/i });
    fireEvent.click(btn);
    expect(rafSpy).not.toHaveBeenCalled();
    expect(body.style.transform).toContain('rotateY(180deg)');
  });

  it('renders ProductTiltedCard visibly on initial mount without disabling intro reveal', () => {
    const { container } = render(
      <ProductTiltedCard
        product={{
          _id: 'prod-1',
          name: 'Corrugated Birch Crate',
          price: 42,
          stock: 10,
          imageUrl: '/catalog/birch-crate.jpg',
          category: { name: 'Crates' },
        }}
      />
    );

    const body = container.querySelector('.tilted-card__body');
    expect(body.style.opacity).not.toBe('0');
  });
});
