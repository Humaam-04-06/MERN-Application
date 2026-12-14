const USD_PRICE_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

const ORDER_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const ORDER_DATETIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** Formats a numeric price as USD currency ($0.00). */
export function formatPrice(value) {
  const num = Number(value);
  return Number.isFinite(num) ? USD_PRICE_FORMATTER.format(num) : '$0.00';
}

/** Formats dynamic customer buyer count for product cards and detail pages. */
export function formatPurchaseCount(value) {
  const count = Math.max(0, Math.floor(Number(value) || 0));
  if (count === 0) return '0 purchased';
  if (count === 1) return '1 person purchased';
  return `${count} people purchased`;
}

/** Formats an ISO timestamp as a concise calendar date (e.g., Dec 10, 2026). */
export function formatOrderDate(value) {
  if (!value) return 'Unknown date';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown date' : ORDER_DATE_FORMATTER.format(date);
}

/** Formats an ISO timestamp with calendar date and time for audit timelines. */
export function formatOrderDateTime(value) {
  if (!value) return 'Unknown date';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown date' : ORDER_DATETIME_FORMATTER.format(date);
}
