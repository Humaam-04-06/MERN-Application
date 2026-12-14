import { onCLS, onINP, onLCP } from 'web-vitals';

/** Registers passive Core Web Vitals observers without blocking initial paint. */
export function initWebVitals(onReport) {
  if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') {
    return;
  }

  const record = (metric) => {
    try {
      window.__STOW_VITALS__ = window.__STOW_VITALS__ || {};
      window.__STOW_VITALS__[metric.name] = Math.round(metric.value * 100) / 100;
      onReport?.(metric);
    } catch {
      // Telemetry must never surface errors to visitors
    }
  };

  try {
    onLCP(record);
    onINP(record);
    onCLS(record);
  } catch {
    // Ignore unsupported Web Vitals observers in constrained WebViews
  }
}
