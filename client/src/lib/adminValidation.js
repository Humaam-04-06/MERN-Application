import { OBJECT_ID_PATTERN } from './orderValidation.js';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const CUSTOM_CATEGORY_VALUE = '__custom__';
const INLINE_OPTIMIZE_THRESHOLD_BYTES = 380 * 1024;

/** Optimizes large >380KB uploaded images via canvas WebP/JPEG resize when supported by the browser. */
export async function optimizeProductImageFile(file) {
  if (
    !file ||
    file.size <= INLINE_OPTIMIZE_THRESHOLD_BYTES ||
    typeof document === 'undefined' ||
    typeof createImageBitmap !== 'function'
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width || 1, bitmap.height || 1));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close?.();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const encode = (mime, quality) =>
      new Promise((resolve) => canvas.toBlob(resolve, mime, quality));

    let blob = await encode('image/webp', 0.84);
    if (!blob || blob.size === 0 || !ALLOWED_IMAGE_MIMES.has(blob.type)) {
      blob = await encode('image/jpeg', 0.86);
    }

    if (blob && blob.size > 0 && blob.size < file.size) {
      const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      const baseName = (file.name || 'product').replace(/\.[^.]+$/, '');
      return new File([blob], `${baseName}.${ext}`, { type: blob.type });
    }
  } catch {
    return file;
  }
  return file;
}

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
  const isCustomCategory = category === CUSTOM_CATEGORY_VALUE;
  let customCategory = null;
  if (isCustomCategory) {
    const catCheck = validateCategoryForm({
      name: raw.customCategoryName,
      description: raw.customCategoryDescription,
    });
    if (catCheck.errors.name) {
      errors.customCategoryName = catCheck.errors.name;
    }
    if (catCheck.errors.description) {
      errors.customCategoryDescription = catCheck.errors.description;
    }
    customCategory = catCheck.clean;
  } else if (!OBJECT_ID_PATTERN.test(category)) {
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
      isCustomCategory,
      customCategory,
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

export const ORDER_TRANSITIONS = {
  Pending: ['Processing', 'Shipped', 'Delivered', 'Cancelled'],
  Processing: ['Shipped', 'Delivered', 'Cancelled'],
  Shipped: ['Delivered'],
  Delivered: [],
  Cancelled: [],
};

/** Returns valid next statuses allowed by server order state machine. */
export function getAllowedOrderTransitions(currentStatus) {
  return ORDER_TRANSITIONS[currentStatus] || [];
}

/** Validates admin order status updates against updateOrderStatusSchema and transition rules. */
export function validateOrderStatusUpdate({ currentStatus, nextStatus, note = '' } = {}) {
  const allowed = getAllowedOrderTransitions(currentStatus);
  const cleanNote = String(note || '').trim();
  const errors = {};

  if (!allowed.includes(nextStatus)) {
    errors.status = `Cannot transition order from ${currentStatus || 'Unknown'} to ${nextStatus || 'empty'}.`;
  }
  if (cleanNote.length > 200) {
    errors.note = 'Status note cannot exceed 200 characters.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    clean: {
      status: nextStatus,
      note: cleanNote,
    },
  };
}
