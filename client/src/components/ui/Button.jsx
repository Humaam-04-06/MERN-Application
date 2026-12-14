import { Children, isValidElement, useCallback, useEffect, useRef, useState } from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { cn } from '../../lib/cn.js';
import { sanitizeNavUrl } from '../../lib/sanitizeUrl.js';
import RadialRevealButton from '../originkit/ui/radial-reveal-button.tsx';
import VelourBolster from '../originkit/ui/velour-bolster.tsx';

// Cap simultaneous WebGL2 contexts across mounted VelourBolster instances so dense grids
// never exhaust Chromium's context budget while allowing all landing CTAs + navbar live WebGL.
const MAX_ACTIVE_VELOUR_GL = 6;
const activeVelourSlots = new Set();
let nextVelourSlotToken = 1;

function extractText(node) {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join(' ').trim();
  }
  if (isValidElement(node)) {
    return extractText(node.props?.children);
  }
  return '';
}

const VELOUR_DIMENSIONS = {
  sm: { minWidth: 118, height: 38, buttonHeight: 600, radius: 300, fontSize: 14, baseWidth: 2050 },
  md: { minWidth: 148, height: 44, buttonHeight: 620, radius: 310, fontSize: 15, baseWidth: 2250 },
  lg: { minWidth: 184, height: 50, buttonHeight: 640, radius: 320, fontSize: 16, baseWidth: 2450 },
};

const RADIAL_SIZE = {
  sm: { padding: '7px 14px', fontSize: 14 },
  md: { padding: '9px 18px', fontSize: 15 },
  lg: { padding: '12px 24px', fontSize: 16 },
};

const RADIAL_VARIANTS = {
  secondary: {
    colors: {
      fill: 'var(--color-surface-muted)',
      textColor: 'var(--color-ink)',
      hoverFill: 'var(--color-surface-accent)',
      hoverTextColor: 'var(--color-ink)',
    },
    border: { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--color-border)' },
  },
  outline: {
    colors: {
      fill: 'var(--color-surface)',
      textColor: 'var(--color-ink)',
      hoverFill: 'var(--color-surface-muted)',
      hoverTextColor: 'var(--color-ink)',
    },
    border: { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--color-border)' },
  },
  ghost: {
    colors: {
      fill: 'transparent',
      textColor: 'var(--color-ink)',
      hoverFill: 'var(--color-surface-muted)',
      hoverTextColor: 'var(--color-ink)',
    },
    border: { borderWidth: 0, borderStyle: 'solid', borderColor: 'transparent' },
  },
  danger: {
    colors: {
      fill: 'var(--color-danger)',
      textColor: '#ffffff',
      hoverFill: 'var(--color-danger-soft)',
      hoverTextColor: 'var(--color-danger)',
    },
    border: { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--color-danger)' },
  },
};

const HIDDEN_SUBMIT_STYLE = {
  position: 'absolute',
  width: 0,
  height: 0,
  opacity: 0,
  padding: 0,
  margin: 0,
  border: 0,
  overflow: 'hidden',
  pointerEvents: 'none',
};

function getWrapperProps(rest) {
  const wrapperProps = {};
  for (const [key, value] of Object.entries(rest)) {
    if (
      key === 'id' ||
      key === 'title' ||
      key === 'aria-describedby' ||
      key.startsWith('data-')
    ) {
      wrapperProps[key] = value;
    }
  }
  return wrapperProps;
}

function RouterAwareButton({
  className,
  variant = 'primary',
  size = 'md',
  asChild = false,
  type = 'button',
  disabled = false,
  onClick,
  children,
  icon,
  style,
  inRouter,
  ...rest
}) {
  const navigate = inRouter ? useNavigate() : null;
  const wrapperRef = useRef(null);

  const childElement = asChild && isValidElement(children) ? children : null;
  const rawHref = childElement?.props?.to || childElement?.props?.href || rest.href || '';
  const linkState = childElement?.props?.state ?? rest.state;
  const safeHref = rawHref ? sanitizeNavUrl(String(rawHref)) : '';
  const isInternalLink = Boolean(safeHref && safeHref.startsWith('/') && !safeHref.startsWith('//'));
  const label = extractText(children) || String(rest['aria-label'] || 'Action');
  const needsSubmitProxy = !safeHref && type === 'submit';
  const wrapperProps = getWrapperProps(rest);
  const ariaPressed = rest['aria-pressed'];
  const ariaLabel = rest['aria-label'];
  const isHighlighted = variant === 'primary' || variant === 'accent';
  const [hasWebglSlot, setHasWebglSlot] = useState(false);

  useEffect(() => {
    if (!isHighlighted) {
      setHasWebglSlot(false);
      return undefined;
    }
    const isCoarseTouch =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    if (isCoarseTouch || activeVelourSlots.size >= MAX_ACTIVE_VELOUR_GL) {
      setHasWebglSlot(false);
      return undefined;
    }
    const token = nextVelourSlotToken++;
    activeVelourSlots.add(token);
    setHasWebglSlot(true);
    return () => {
      activeVelourSlots.delete(token);
      setHasWebglSlot(false);
    };
  }, [isHighlighted]);

  useEffect(() => {
    const inner = wrapperRef.current?.querySelector(
      'button:not([data-submit-proxy="true"]), a'
    );
    if (!inner) return;
    if (ariaPressed === undefined) {
      inner.removeAttribute('aria-pressed');
    } else {
      inner.setAttribute('aria-pressed', String(ariaPressed));
    }
    if (ariaLabel === undefined) {
      if (!isHighlighted) inner.removeAttribute('aria-label');
    } else {
      inner.setAttribute('aria-label', String(ariaLabel));
    }
    if (inner.tagName === 'BUTTON') {
      inner.disabled = Boolean(disabled);
    } else if (disabled) {
      inner.setAttribute('aria-disabled', 'true');
      inner.setAttribute('tabindex', '-1');
    } else {
      inner.removeAttribute('aria-disabled');
      inner.removeAttribute('tabindex');
    }
  }, [ariaPressed, ariaLabel, disabled, isHighlighted, safeHref]);

  const handleWrapperClick = useCallback(
    (event) => {
      if (event.target instanceof Element && event.target.getAttribute('data-submit-proxy') === 'true') {
        return;
      }
      if (disabled) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      childElement?.props?.onClick?.(event);
      onClick?.(event);

      if (event.defaultPrevented) return;

      const isModifiedClick =
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        (typeof event.button === 'number' && event.button !== 0);

      if (isInternalLink && navigate && !isModifiedClick) {
        event.preventDefault();
        navigate(safeHref, linkState !== undefined ? { state: linkState } : undefined);
        return;
      }

      if (needsSubmitProxy) {
        const form = event.currentTarget.closest('form');
        if (form) {
          if (typeof form.requestSubmit === 'function') {
            form.requestSubmit();
          } else {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          }
        }
      }
    },
    [disabled, childElement, onClick, isInternalLink, navigate, safeHref, linkState, needsSubmitProxy]
  );

  const submitProxy = needsSubmitProxy ? (
    <button
      type="submit"
      data-submit-proxy="true"
      tabIndex={-1}
      aria-hidden="true"
      disabled={disabled}
      style={HIDDEN_SUBMIT_STYLE}
    />
  ) : null;

  if (isHighlighted) {
    const dim = VELOUR_DIMENSIONS[size] || VELOUR_DIMENSIONS.md;
    const widthEstimate = Math.max(dim.minWidth, label.length * 10 + 48);
    const buttonWidth = Math.max(dim.baseWidth, Math.round((widthEstimate / dim.height) * dim.buttonHeight));
    const fabric = variant === 'accent' ? 'var(--velour-accent-bg)' : 'var(--velour-primary-bg)';
    const textColor = variant === 'accent' ? 'var(--velour-accent-ink)' : 'var(--velour-primary-ink)';

    return (
      <span
        ref={wrapperRef}
        {...wrapperProps}
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center',
          disabled && 'pointer-events-none opacity-50',
          className
        )}
        aria-disabled={disabled || undefined}
        style={{ width: widthEstimate, maxWidth: '100%', height: dim.height, ...style }}
        onClick={handleWrapperClick}
      >
        <VelourBolster
          text={label}
          link={safeHref}
          forceFallback={!hasWebglSlot}
          background="transparent"
          fabric={fabric}
          textColor={textColor}
          buttonWidth={buttonWidth}
          buttonHeight={dim.buttonHeight}
          radius={dim.radius}
          font={{
            fontFamily: 'Akaya Kanadaka, system-ui, sans-serif',
            fontWeight: 700,
            fontSize: Math.round(dim.fontSize * 13.5),
          }}
          style={{
            width: '100%',
            height: '100%',
            aspectRatio: 'auto',
            overflow: hasWebglSlot ? 'visible' : 'hidden',
          }}
        />
        {submitProxy}
      </span>
    );
  }

  const normalSpec = RADIAL_VARIANTS[variant] || RADIAL_VARIANTS.secondary;
  const sizeSpec = RADIAL_SIZE[size] || RADIAL_SIZE.md;
  const isExternal = Boolean(safeHref && /^https?:\/\//i.test(safeHref));
  const fullWidthStyle = className?.includes('w-full') ? { width: '100%' } : undefined;

  return (
    <span
      ref={wrapperRef}
      {...wrapperProps}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center',
        disabled && 'pointer-events-none opacity-50',
        className
      )}
      aria-disabled={disabled || undefined}
      onClick={handleWrapperClick}
    >
      <RadialRevealButton
        label={label}
        link={safeHref}
        newTab={isExternal}
        rounded={100}
        padding={sizeSpec.padding}
        colors={normalSpec.colors}
        border={normalSpec.border}
        addIcon={Boolean(icon)}
        gap={8}
        icon={
          icon
            ? {
                type: 'symbol',
                symbol: icon,
                side: 'left',
                size: 16,
                color: 'currentColor',
                hoverColor: 'currentColor',
              }
            : undefined
        }
        font={{
          fontFamily: 'var(--font-body)',
          fontWeight: 600,
          fontSize: sizeSpec.fontSize,
          lineHeight: '1.25em',
        }}
        style={{
          pointerEvents: disabled ? 'none' : 'auto',
          ...fullWidthStyle,
          ...style,
        }}
      />
      {submitProxy}
    </span>
  );
}

export function Button(props) {
  const inRouter = useInRouterContext();
  return <RouterAwareButton {...props} inRouter={inRouter} />;
}
