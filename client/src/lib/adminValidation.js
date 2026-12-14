import { OBJECT_ID_PATTERN } from './orderValidation.js';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Extracts safe user-readable error text from admin API responses. */
export function extractAdminError(error, fallback) {
  const data = error?.response?.data;
  if (typeof data?.error?.message === 'string' && data.error.message.trim()) {
    return data.error.message.trim();
  }
  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message.trim();
  }
  return fallback;
}

/** Validates category creation/edit input against createCategorySchema / updateCategorySchema. */
export function validateCategoryForm(raw = {}) {
  const name = String(raw.name || '').trim();
  const description = String(raw.description || '').trim();
  const errors = {};

  if (name.length < 2 || name.length > 80) {
    errors.name = 'Category name must be between 2 and 80 characters.';
  }
  if (description.length > 500) {
    errors.description = 'Description cannot exceed 500 characters.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    clean: { name, description },
  };
}

/** Validates an optional uploaded image File for size and JPEG/PNG/WebP MIME type. */
export function validateProductImageFile(file) {
  if (!file) return { isValid: true, error: '' };
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    return { isValid: false, error: 'Only JPEG, PNG, or WebP images are allowed.' };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { isValid: false, error: 'Image file exceeds 2 MB maximum size.' };
  }
  return { isValid: true, error: '' };
}

/** Validates product fields & optional uploaded image against product.schema.js & upload.js. */
export function validateProductForm(raw = {}, imageFile = null) {
  const name = String(raw.name || '').trim();
  const description = String(raw.description || '').trim();
  const priceStr = String(raw.price ?? '').trim();
  const stockStr = String(raw.stock ?? '').trim();
  const priceNum = Number(priceStr);
  const stockNum = Number(stockStr);
  const category = String(raw.category || '').trim();
  const isActive = Boolean(raw.isActive ?? true);
  const errors = {};

  if (name.length < 2 || name.length > 150) {
    errors.name = 'Product name must be between 2 and 150 characters.';
  }
  if (description.length < 2 || description.length > 2000) {
    errors.description = 'Description must be between 2 and 2000 characters.';
  }
  if (priceStr === '' || !Number.isFinite(priceNum) || priceNum < 0) {
    errors.price = 'Price must be a valid non-negative number.';
  }
  if (stockStr === '' || !Number.isInteger(stockNum) || stockNum < 0) {
    errors.stock = 'Stock quantity must be a whole number 0 or greater.';
  }
  if (!OBJECT_ID_PATTERN.test(category)) {
    errors.category = 'Select a valid category.';
  }

  const fileCheck = validateProductImageFile(imageFile);
  if (!fileCheck.isValid) {
    errors.image = fileCheck.error;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    clean: {
      name,
      description,
      price: priceNum,
      stock: stockNum,
      category,
      isActive,
    },
  };
}

/** Builds a clean multipart FormData payload matching uploadProductImage + product validators. */
export function buildProductFormData(clean, imageFile = null) {
  const formData = new FormData();
  formData.append('name', clean.name);
  formData.append('description', clean.description);
  formData.append('price', String(clean.price));
  formData.append('stock', String(clean.stock));
  formData.append('category', clean.category);
  formData.append('isActive', String(clean.isActive));
  if (imageFile) {
    formData.append('image', imageFile);
  }
  return formData;
}
