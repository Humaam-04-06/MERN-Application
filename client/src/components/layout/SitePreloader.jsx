import { useEffect, useRef, useState } from 'react';
import { StowLogoMark } from '../ui/StowBrandLogo.jsx';
import './SitePreloader.css';

/** Branded STOW Olive & Cream preloader curtain that reveals the app cleanly once hydrated. */
export function SitePreloader({
  minDurationMs = 520,
  exitDurationMs = 340,
  forceEnabled = false,
  onComplete,
}) {
  const isTestMode = import.meta.env.MODE === 'test';
  const [phase, setPhase] = useState(() =>
    isTestMode && !forceEnabled ? 'done' : 'active'
  );
  const rootRef = useRef(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (phase !== 'active' || typeof document === 'undefined') {
      return undefined;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const sibling = rootRef.current?.nextElementSibling;
    const hadInert = sibling?.hasAttribute('inert') ?? false;
    if (sibling && !hadInert) {
      sibling.setAttribute('inert', '');
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      if (sibling && !hadInert) {
        sibling.removeAttribute('inert');
      }
    };
  }, [phase]);

  useEffect(() => {
    if (isTestMode && !forceEnabled) {
      return undefined;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (reducedMotion) {
      const doneTimer = window.setTimeout(() => {
        setPhase('done');
        onCompleteRef.current?.();
      }, 0);
      return () => window.clearTimeout(doneTimer);
    }

    let cancelled = false;
    let minTimerId = 0;
    let fontTimeoutId = 0;
    let exitTimer = 0;

    const minDelay = new Promise((resolve) => {
      minTimerId = window.setTimeout(resolve, Math.max(0, minDurationMs));
    });
    const fontsReady =
      typeof document !== 'undefined' && document.fonts?.ready
        ? Promise.race([
            document.fonts.ready.catch(() => undefined),
            new Promise((resolve) => {
              fontTimeoutId = window.setTimeout(resolve, 900);
            }),
          ])
        : Promise.resolve();

    Promise.all([minDelay, fontsReady]).then(() => {
      if (cancelled) return;
      setPhase('exiting');
      exitTimer = window.setTimeout(() => {
        if (!cancelled) {
          setPhase('done');
          onCompleteRef.current?.();
        }
      }, Math.max(0, exitDurationMs));
    });

    return () => {
      cancelled = true;
      window.clearTimeout(minTimerId);
      window.clearTimeout(fontTimeoutId);
      window.clearTimeout(exitTimer);
    };
  }, [exitDurationMs, forceEnabled, isTestMode, minDurationMs]);

  if (phase === 'done') {
    return null;
  }

  return (
    <div
      ref={rootRef}
      role="status"
      aria-live="polite"
      aria-label="Loading STOW"
      data-state={phase}
      className="stow-preloader"
    >
      <div className="stow-preloader-inner">
        <div className="stow-preloader-mark">
          <StowLogoMark size={60} />
        </div>
        <p className="stow-preloader-title">STOW</p>
        <p className="stow-preloader-sub">Preparing stockroom ledger</p>
        <div className="stow-preloader-bar" aria-hidden="true">
          <span className="stow-preloader-fill" />
        </div>
      </div>
    </div>
  );
}
