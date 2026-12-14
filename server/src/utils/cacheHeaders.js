/**
 * Applies public edge caching only for anonymous storefront reads and strictly prevents
 * caching authenticated or admin views.
 */
export function applyCatalogCacheHeaders(req, res) {
  const isAuthenticated = Boolean(req?.user || req?.headers?.cookie || req?.headers?.authorization);
  const includesInactive = req?.query?.includeInactive === 'true';
  if (isAuthenticated || includesInactive) {
    res.set('Cache-Control', 'private, no-store');
    return;
  }

  res.vary('Cookie');
  res.set(
    'Cache-Control',
    'public, max-age=15, s-maxage=30, stale-while-revalidate=60'
  );
}
