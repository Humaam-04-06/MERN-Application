const USD_PRICE_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

/** Formats a numeric price as USD currency ($0.00). */
export function formatPrice(value) {
  const num = Number(value);
  return Number.isFinite(num) ? USD_PRICE_FORMATTER.format(num) : '$0.00';
}
