import { AppError } from '../../middleware/errorHandler.js';
import { Category } from '../../models/Category.js';
import { Order } from '../../models/Order.js';
import { Product } from '../../models/Product.js';
import { buildProductFilter } from './product.query.js';

export function createProductService({ imageStorage, logger }) {
  async function safeDeleteImage(publicId) {
    if (!publicId) return;
    try {
      await imageStorage.deleteImage(publicId);
    } catch (err) {
      logger?.warn(
        { publicId, errMessage: err?.message },
        'Failed to delete product image from storage'
      );
    }
  }

  async function listProducts(query, { isAdmin = false } = {}) {
    const filter = buildProductFilter(query, { isAdmin });
    const skip = (query.page - 1) * query.pageSize;
    const sortDir = query.sortOrder === 'asc' ? 1 : -1;

    const [data, totalItems] = await Promise.all([
      Product.find(filter)
        .select('-imagePublicId -__v')
        .populate('category', 'name slug')
        .sort({ [query.sortBy]: sortDir })
        .skip(skip)
        .limit(query.pageSize)
        .lean(),
      Product.countDocuments(filter),
    ]);

    return {
      data,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / query.pageSize)),
      },
    };
  }

  async function getProductById(id, { isAdmin = false } = {}) {
    const product = await Product.findById(id).populate('category', 'name slug');
    if (!product || (!product.isActive && !isAdmin)) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }
    return product.toJSON();
  }

  async function createProduct(data, validatedImage) {
    const categoryExists = await Category.exists({ _id: data.category });
    if (!categoryExists) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Selected category does not exist');
    }

    let uploaded = { imageUrl: '', imagePublicId: '' };
    if (validatedImage) {
      uploaded = await imageStorage.uploadImage(validatedImage.buffer, {
        mime: validatedImage.mime,
        ext: validatedImage.ext,
      });
    }

    try {
      const product = await Product.create({
        ...data,
        imageUrl: uploaded.imageUrl,
        imagePublicId: uploaded.imagePublicId,
      });
      await product.populate('category', 'name slug');
      return product.toJSON();
    } catch (err) {
      await safeDeleteImage(uploaded.imagePublicId);
      throw err;
    }
  }

  async function updateProduct(id, data, validatedImage) {
    const product = await Product.findById(id).select('+imagePublicId');
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }

    if (data.category !== undefined) {
      const categoryExists = await Category.exists({ _id: data.category });
      if (!categoryExists) {
        throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Selected category does not exist');
      }
    }

    const oldPublicId = product.imagePublicId;
    let newUpload = null;
    if (validatedImage) {
      newUpload = await imageStorage.uploadImage(validatedImage.buffer, {
        mime: validatedImage.mime,
        ext: validatedImage.ext,
      });
    }

    Object.assign(product, data);
    if (newUpload) {
      product.imageUrl = newUpload.imageUrl;
      product.imagePublicId = newUpload.imagePublicId;
    }

    try {
      await product.save();
    } catch (err) {
      await safeDeleteImage(newUpload?.imagePublicId);
      throw err;
    }

    if (newUpload && oldPublicId) {
      await safeDeleteImage(oldPublicId);
    }

    await product.populate('category', 'name slug');
    return product.toJSON();
  }

  async function deleteProduct(id) {
    const product = await Product.findById(id).select('+imagePublicId');
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }

    const referencedByOrder = await Order.exists({ 'items.product': id });
    if (referencedByOrder) {
      throw new AppError(
        409,
        'PRODUCT_IN_USE',
        'Cannot delete a product referenced by existing orders; deactivate it instead'
      );
    }

    const publicId = product.imagePublicId;
    await product.deleteOne();
    await safeDeleteImage(publicId);
  }

  return {
    listProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct,
  };
}
