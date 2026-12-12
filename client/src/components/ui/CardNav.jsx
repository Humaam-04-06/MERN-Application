import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowUpRight01Icon } from '@hugeicons/core-free-icons';
import './CardNav.css';

const THEMES = {
  brand: {
    '--cn-panel': 'color-mix(in srgb, var(--color-surface) 88%, transparent)',
    '--cn-solid': 'var(--color-surface)',
    '--cn-edge': 'var(--color-border)',
    '--cn-highlight': 'var(--color-bg)',
    '--cn-shadow':
      '0 20px 42px -22px color-mix(in srgb, var(--color-ink) 28%, transparent), 0 6px 14px -8px color-mix(in srgb, var(--color-ink) 14%, transparent)',
    '--cn-text': 'var(--color-ink)',
    '--cn-muted': 'var(--color-ink-muted)',
    '--cn-hover': 'color-mix(in srgb, var(--color-surface-muted) 65%, transparent)',
    '--cn-ring': 'var(--color-primary)',
    '--cn-tile': 'var(--color-surface)',
    '--cn-tile-rim':
      'inset 0 0 0 1px var(--color-border), 0 4px 10px -5px color-mix(in srgb, var(--color-ink) 16%, transparent)',
    '--cn-cta': 'var(--color-primary)',
    '--cn-cta-ink': 'var(--color-primary-ink)',
    '--cn-cta-shadow':
      '0 6px 14px -6px color-mix(in srgb, var(--color-primary) 45%, transparent)',
    '--cn-cta-hover': 'brightness(1.08)',
  },
  dark: {
    '--cn-panel': 'color-mix(in srgb, var(--palette-olive-dark) 88%, transparent)',
    '--cn-solid': 'var(--palette-olive-dark)',
    '--cn-edge': 'color-mix(in srgb, var(--palette-cornsilk) 18%, transparent)',
    '--cn-highlight': 'color-mix(in srgb, var(--palette-cornsilk) 12%, transparent)',
    '--cn-shadow':
      '0 24px 48px -20px color-mix(in srgb, var(--color-ink) 65%, transparent)',
    '--cn-text': 'var(--palette-cornsilk)',
    '--cn-muted': 'color-mix(in srgb, var(--palette-cornsilk) 75%, transparent)',
    '--cn-hover': 'color-mix(in srgb, var(--palette-cornsilk) 10%, transparent)',
    '--cn-ring': 'var(--palette-sunbeam)',
    '--cn-tile': 'var(--color-primary)',
    '--cn-tile-rim':
      'inset 0 0 0 1px color-mix(in srgb, var(--palette-cornsilk) 16%, transparent)',
    '--cn-cta': 'var(--color-accent)',
    '--cn-cta-ink': 'var(--color-accent-ink)',
    '--cn-cta-shadow':
      '0 6px 16px -6px color-mix(in srgb, var(--color-ink) 45%, transparent)',
    '--cn-cta-hover': 'brightness(0.96)',
  },
  light: {
    '--cn-panel': 'color-mix(in srgb, var(--color-bg) 88%, transparent)',
    '--cn-solid': 'var(--color-bg)',
    '--cn-edge': 'var(--color-border)',
    '--cn-highlight': 'var(--color-surface)',
    '--cn-shadow':
      '0 20px 42px -24px color-mix(in srgb, var(--color-ink) 28%, transparent)',
    '--cn-text': 'var(--color-ink)',
    '--cn-muted': 'var(--color-ink-muted)',
    '--cn-hover': 'color-mix(in srgb, var(--color-surface-muted) 60%, transparent)',
    '--cn-ring': 'var(--color-primary)',
    '--cn-tile': 'var(--color-surface)',
    '--cn-tile-rim': 'inset 0 0 0 1px var(--color-border)',
    '--cn-cta': 'var(--color-primary)',
    '--cn-cta-ink': 'var(--color-primary-ink)',
    '--cn-cta-shadow':
      '0 6px 14px -6px color-mix(in srgb, var(--color-primary) 42%, transparent)',
    '--cn-cta-hover': 'brightness(1.08)',
  },
};

const ROOT = 'card-nav';
const PANEL = 'card-nav__panel';
const RIM = 'card-nav__rim';
const BAR = 'card-nav__bar';
const MENU = 'card-nav__menu';
const BURGER = 'card-nav__burger';
const LINE_TOP = 'card-nav__line card-nav__line--top';
const LINE_BOTTOM = 'card-nav__line card-nav__line--bottom';
const MENU_LABEL = 'card-nav__menu-label';
const WORD_OPEN = 'card-nav__word card-nav__word--open';
const WORD_CLOSE = 'card-nav__word card-nav__word--close';
const LOGO = 'card-nav__logo';
const CTA = 'card-nav__cta';
const CTA_WIDE = 'card-nav__cta card-nav__cta--wide';
const CONTENT = 'card-nav__content';
const CARDS = 'card-nav__cards';
const CARD = 'card-nav__card';
const CARD_HEAD = 'card-nav__card-head';
const LABEL = 'card-nav__label';
const DESCRIPTION = 'card-nav__description';
const LINKS = 'card-nav__links';
const LINK = 'card-nav__link';
const ARROW = 'card-nav__arrow';
const ARROW_OUT = 'card-nav__arrow-icon card-nav__arrow-icon--out';
const ARROW_IN = 'card-nav__arrow-icon card-nav__arrow-icon--in';

const DEFAULT_ITEMS = [
  {
    label: 'Storefront',
    description: 'Browse catalog and live inventory.',
    links: [
      { label: 'Home', href: '/' },
      { label: 'Products', href: '/products' },
    ],
  },
];

const NARROW = 560;
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function sanitizeNavUrl(rawUrl, { fallback = '#', allowDataImage = false } = {}) {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  // Strip control characters and whitespace when checking protocol prefix
  const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '');
  if (/^(javascript|vbscript):/i.test(normalized)) {
    return fallback;
  }

  if (normalized.startsWith('/') || normalized.startsWith('./') || normalized.startsWith('../') || normalized.startsWith('#')) {
    return trimmed;
  }

  if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(normalized)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return trimmed;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

const easeOut = (t) => 1 - (1 - t) ** 3;

const contrastInk = (color) => {
  const hex = String(color || '')
    .trim()
    .replace('#', '');
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return null;
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex;
  const channel = (index) => {
    const value = parseInt(full.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  return luminance > 0.36 ? 'var(--color-ink)' : 'var(--color-primary-ink)';
};

const CardNav = ({
  logo,
  logoAlt = 'Logo',
  logoHref = '/',
  items = DEFAULT_ITEMS,
  cta,
  theme = 'brand',
  surface = 'glass',
  openOn = 'click',
  cardEffect = 'rise',
  stagger = 0.12,
  bounce = 0.2,
  speed = 1,
  cardHeight = 176,
  maxWidth = 960,
  accentColor,
  menuLabel = true,
  intro = true,
  defaultOpen = false,
  open: openProp,
  onOpenChange,
  linkComponent: LinkComponent = 'a',
  onLinkClick,
  rightSlot = null,
  ariaLabel = 'Primary navigation',
  className = '',
  style,
}) => {
  const safeItems = Array.isArray(items) ? items : DEFAULT_ITEMS;
  const safeLogoHref = sanitizeNavUrl(logoHref);
  const safeLogoSrc = typeof logo === 'string' ? sanitizeNavUrl(logo, { fallback: '', allowDataImage: true }) : null;
  const contentId = useId();
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const contentRef = useRef(null);
  const menuRef = useRef(null);
  const cardRefs = useRef([]);
  const engineRef = useRef(null);
  const leaveRef = useRef(0);
  const barRef = useRef(null);
  const introRef = useRef(intro);
  const [openState, setOpenState] = useState(defaultOpen);
  const [narrow, setNarrow] = useState(false);
  const [shown, setShown] = useState(defaultOpen);

  const controlled = openProp !== undefined;
  const hasCta = Boolean(cta);
  const open = controlled ? openProp : openState;

  const settings = {
    open,
    cardEffect,
    stagger: clamp(stagger, 0, 0.3),
    bounce: clamp(bounce, 0, 1),
    speed: clamp(speed, 0.2, 3),
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const palette = THEMES[theme] ?? THEMES.brand;
  const vars = {
    ...palette,
    '--cn-max': `${maxWidth}px`,
    '--cn-bar': '60px',
    '--cn-inset': '8px',
    '--cn-gap': '8px',
    '--cn-radius': '18px',
    '--cn-logo': '26px',
    '--cn-card': `${cardHeight}px`,
  };

  if (surface === 'glass') vars['--cn-blur'] = 'blur(20px) saturate(1.4)';
  if (surface === 'solid') {
    vars['--cn-panel'] = palette['--cn-solid'];
    vars['--cn-blur'] = 'none';
  }
  if (accentColor) {
    vars['--cn-cta'] = accentColor;
    vars['--cn-cta-ink'] = contrastInk(accentColor) || 'var(--color-primary-ink)';
    vars['--cn-cta-hover'] = 'brightness(1.06)';
  }

  const setOpen = (next) => {
    if (next === open) return;
    if (!controlled) setOpenState(next);
    onOpenChange?.(next);
  };
  const setOpenRef = useRef(setOpen);
  setOpenRef.current = setOpen;

  useEffect(() => {
    const panel = panelRef.current;
    const content = contentRef.current;
    if (!panel || !content) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const state = { p: settingsRef.current.open ? 1 : 0, v: 0, height: content.offsetHeight, bar: 60 };
    let raf = 0;
    let last = 0;

    const render = () => {
      const s = settingsRef.current;
      state.bar = parseFloat(getComputedStyle(panel).getPropertyValue('--cn-bar')) || 60;
      panel.style.height = `${state.bar + Math.max(0, state.p) * state.height}px`;
      const cards = cardRefs.current.filter(Boolean);
      const count = cards.length;
      const lag = count > 1 ? Math.min(s.stagger, 0.7 / (count - 1)) : 0;
      const span = 1 - lag * (count - 1);
      cards.forEach((card, index) => {
        const local = clamp((state.p - index * lag) / Math.max(span, 0.05), 0, 1);
        const e = easeOut(local);
        if (s.cardEffect === 'unfold') {
          card.style.transform = `translateY(${(1 - e) * -10}px) rotateX(${(1 - e) * -72}deg)`;
          card.style.opacity = `${clamp(local * 1.8, 0, 1)}`;
          card.style.filter = '';
        } else if (s.cardEffect === 'fade') {
          card.style.transform = `translateY(${(1 - e) * 6}px)`;
          card.style.opacity = `${e}`;
          card.style.filter = e < 0.999 ? `blur(${(1 - e) * 6}px)` : '';
        } else {
          card.style.transform = `translateY(${(1 - e) * 26}px) scale(${0.97 + 0.03 * e})`;
          card.style.opacity = `${e}`;
          card.style.filter = '';
        }
      });
    };

    const tick = (now) => {
      raf = 0;
      const s = settingsRef.current;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const target = s.open ? 1 : 0;
      if (reduce) {
        state.p = target;
        state.v = 0;
      } else {
        const k = 160 * s.speed * s.speed;
        const zeta = s.open ? 1 - 0.68 * s.bounce : 1;
        const steps = Math.ceil(dt / (1 / 240));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
          state.v += (-k * (state.p - target) - 2 * zeta * Math.sqrt(k) * state.v) * h;
          state.p += state.v * h;
        }
      }
      const done = Math.abs(state.p - target) < 0.0005 && Math.abs(state.v) < 0.002;
      if (done) {
        state.p = target;
        state.v = 0;
      }
      render();
      if (done && target === 0) setShown(false);
      if (!done) raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    engineRef.current = {
      wake,
      refresh: () => {
        state.height = content.offsetHeight;
        render();
      },
    };

    render();
    const observer = new ResizeObserver(() => {
      state.height = content.offsetHeight;
      render();
    });
    observer.observe(content);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      engineRef.current = null;
    };
  }, [safeItems.length, hasCta, narrow]);

  useLayoutEffect(() => {
    if (open) setShown(true);
    engineRef.current?.refresh();
    engineRef.current?.wake();
  }, [open]);

  useEffect(() => {
    engineRef.current?.refresh();
  });

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const measure = () => setNarrow(root.offsetWidth < NARROW);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      const target = event.target;
      if (target instanceof Node && rootRef.current?.contains(target)) return;
      setOpenRef.current(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setOpenRef.current(false);
      menuRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(leaveRef.current), []);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const bar = barRef.current;
    if (!panel || !bar || !introRef.current) return;
    introRef.current = false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (typeof panel.animate !== 'function') return;
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 18;
    panel.animate(
      [
        { clipPath: `inset(0px ${Math.max(0, (width - height) / 2)}px round ${height / 2}px)`, opacity: 0 },
        { clipPath: `inset(0px 0px round ${radius}px)`, opacity: 1 },
      ],
      { duration: 820, easing: EASE_OUT, fill: 'backwards' }
    );
    Array.from(bar.children).forEach((child, index) => {
      if (typeof child.animate !== 'function') return;
      child.animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 560, delay: 220 + index * 70, easing: EASE_OUT, fill: 'backwards' }
      );
    });
  }, []);

  const hover = openOn === 'hover';

  const onPointerEnter = (event) => {
    if (!hover || event.pointerType === 'touch') return;
    window.clearTimeout(leaveRef.current);
    setOpen(true);
  };

  const onPointerLeave = (event) => {
    if (!hover || event.pointerType === 'touch') return;
    window.clearTimeout(leaveRef.current);
    leaveRef.current = window.setTimeout(() => setOpenRef.current(false), 160);
  };

  const anchor = (target, props, children) => {
    if (!target.href) {
      return (
        <button type="button" {...props}>
          {children}
        </button>
      );
    }
    const safeHref = sanitizeNavUrl(target.href);
    return (
      <LinkComponent href={safeHref} {...props}>
        {children}
      </LinkComponent>
    );
  };

  // Trim stale card refs whenever items count or narrow CTA layout shrinks
  cardRefs.current.length = safeItems.length + (cta && narrow ? 1 : 0);

  const ctaButton = (target, wide) =>
    anchor(
      target,
      {
        className: wide ? CTA_WIDE : CTA,
        tabIndex: wide && !open ? -1 : undefined,
        onClick: (event) => {
          target.onClick?.(event);
          if (wide) setOpen(false);
        },
      },
      target.label
    );

  return (
    <div
      ref={rootRef}
      className={[ROOT, className].filter(Boolean).join(' ')}
      data-open={open ? '' : undefined}
      data-shown={shown || open ? '' : undefined}
      data-narrow={narrow ? '' : undefined}
      style={{ ...vars, ...style }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <nav ref={panelRef} className={PANEL} aria-label={ariaLabel} data-lenis-prevent="">
        <div ref={barRef} className={BAR}>
          <button
            ref={menuRef}
            type="button"
            className={MENU}
            data-icon-only={menuLabel ? undefined : ''}
            aria-expanded={open}
            aria-controls={contentId}
            aria-label={menuLabel ? undefined : open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen(!open)}
          >
            <span className={BURGER} aria-hidden="true">
              <span className={LINE_TOP} />
              <span className={LINE_BOTTOM} />
            </span>
            {menuLabel && (
              <span className={MENU_LABEL}>
                <span className={WORD_OPEN} aria-hidden={open}>
                  Menu
                </span>
                <span className={WORD_CLOSE} aria-hidden={!open}>
                  Close
                </span>
              </span>
            )}
          </button>

          {logo && (
            <LinkComponent href={safeLogoHref} className={LOGO} aria-label={logoAlt}>
              {typeof logo === 'string' ? (
                safeLogoSrc ? <img src={safeLogoSrc} alt="" draggable={false} /> : null
              ) : (
                logo
              )}
            </LinkComponent>
          )}

          {(rightSlot || (cta && !narrow)) && (
            <div className="card-nav__actions">
              {rightSlot}
              {cta && !narrow && ctaButton(cta, false)}
            </div>
          )}
        </div>

        <div ref={contentRef} id={contentId} className={CONTENT} aria-hidden={!open}>
          <div className={CARDS}>
            {safeItems.map((item, index) => (
              <div
                key={`${item.label}-${index}`}
                ref={(element) => {
                  cardRefs.current[index] = element;
                }}
                className={CARD}
                data-tinted={item.bgColor ? '' : undefined}
                style={item.bgColor ? { background: item.bgColor, color: item.textColor } : undefined}
              >
                <div className={CARD_HEAD}>
                  <span className={LABEL}>{item.label}</span>
                  {item.description && <p className={DESCRIPTION}>{item.description}</p>}
                </div>
                <ul className={LINKS}>
                  {(item.links ?? []).map((link, linkIndex) => (
                    <li key={`${link.label}-${linkIndex}`}>
                      {anchor(
                        link,
                        {
                          className: LINK,
                          'aria-label': link.ariaLabel,
                          tabIndex: open ? undefined : -1,
                          onClick: (event) => {
                            link.onClick?.(event);
                            onLinkClick?.(link, item, event);
                            setOpen(false);
                          },
                        },
                        <>
                          <span className={ARROW} aria-hidden="true">
                            <HugeiconsIcon className={ARROW_OUT} icon={ArrowUpRight01Icon} size={14} strokeWidth={2} />
                            <HugeiconsIcon className={ARROW_IN} icon={ArrowUpRight01Icon} size={14} strokeWidth={2} />
                          </span>
                          {link.label}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {cta && narrow && (
            <div
              ref={(element) => {
                cardRefs.current[safeItems.length] = element;
              }}
            >
              {ctaButton(cta, true)}
            </div>
          )}
        </div>
        <span className={RIM} />
      </nav>
    </div>
  );
};

export default CardNav;
