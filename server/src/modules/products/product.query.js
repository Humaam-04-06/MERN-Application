import mongoose from 'mongoose';

export function escapeRegex(input) {
  return String(input).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds a ReDoS-safe, Mongoose sanitizeFilter-compatible Product query filter.
 */
export function buildProductFilter(
  { search, category, minPrice, maxPrice, inStock, includeInactive } = {},
  { isAdmin = false } = {}
) {
  const filter = {};

  if (!(isAdmin && includeInactive)) {
    filter.isActive = true;
  }

  if (typeof search === 'string' && search.trim()) {
    const safePattern = escapeRegex(search.trim());
    filter.name = mongoose.trusted({ $regex: safePattern, $options: 'i' });
  }

  if (category && mongoose.Types.ObjectId.isValid(category)) {
    filter.category = new mongoose.Types.ObjectId(category);
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    const range = {};
    if (minPrice !== undefined) range.$gte = Number(minPrice);
    if (maxPrice !== undefined) range.$lte = Number(maxPrice);
    filter.price = mongoose.trusted(range);
  }

  if (inStock === true || inStock === 'true') {
    filter.stock = mongoose.trusted({ $gt: 0 });
  }

  return filter;
}
