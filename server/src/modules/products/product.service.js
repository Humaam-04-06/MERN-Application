import mongoose from 'mongoose';
import { AppError } from '../../middleware/errorHandler.js';
import { Category } from '../../models/Category.js';
import { Order } from '../../models/Order.js';
import { Product } from '../../models/Product.js';
import { buildProductFilter } from './product.query.js';

const MAX_INLINE_PRODUCT_BYTES = 750 * 1024;

export function createProductService({ imageStorage, logger }) {
  async function storeProductImage(validatedImage) {
    if (!validatedImage) {
      return { imageUrl: '', imagePublicId: '' };
    }

    if (
      imageStorage?.isConfigured !== false &&
      typeof imageStorage?.uploadImage === 'function'
    ) {
      return imageStorage.uploadImage(validatedImage.buffer, {
        mime: validatedImage.mime,
        ext: validatedImage.ext,
      });
    }

    if (validatedImage.buffer.length > MAX_INLINE_PRODUCT_BYTES) {
      throw new AppError(
        422,
        'IMAGE_TOO_LARGE',
        'Image file exceeds 750 KB limit when Cloudinary storage is not configured'
      );
    }

    return {
      imageUrl: `data:${validatedImage.mime};base64,${validatedImage.buffer.toString('base64')}`,
      imagePublicId: '',
    };
  }
  async function getPurchaseStatsByProductIds(productIds) {
    const statsMap = new Map();
    if (!Array.isArray(productIds) || productIds.length === 0) {
      return statsMap;
    }

    const rows = await Order.aggregate([
      {
        $match: {
          status: { $ne: 'Cancelled' },
          'items.product': { $in: productIds },
        },
      },
      { $unwind: '$items' },
      {
        $match: {
          'items.product': { $in: productIds },
        },
      },
      {
        $group: {
          _id: '$items.product',
          buyers: { $addToSet: '$user' },
          unitsSold: { $sum: '$items.quantity' },
        },
      },
      {
        $project: {
          _id: 1,
          purchaseCount: { $size: '$buyers' },
          unitsSold: 1,
        },
      },
    ]);

    for (const row of rows) {
      statsMap.set(String(row._id), {
        purchaseCount: Number(row.purchaseCount) || 0,
        unitsSold: Number(row.unitsSold) || 0,
      });
    }

    return statsMap;
  }

  function withPurchaseStats(productObj, statsMap) {
    const stats = statsMap.get(String(productObj._id));
    return {
      ...productObj,
      purchaseCount: stats ? stats.purchaseCount : 0,
      unitsSold: stats ? stats.unitsSold : 0,
    };
  }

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

    if (query.sortBy === 'popular') {
      const candidates = await Product.find(filter)
        .select('_id createdAt')
        .lean();
      const totalItems = candidates.length;
      const statsMap = await getPurchaseStatsByProductIds(candidates.map((c) => c._id));

      candidates.sort((a, b) => {
        const sa = statsMap.get(String(a._id)) || { purchaseCount: 0, unitsSold: 0 };
        const sb = statsMap.get(String(b._id)) || { purchaseCount: 0, unitsSold: 0 };
        if (sa.purchaseCount !== sb.purchaseCount) {
          return (sa.purchaseCount - sb.purchaseCount) * sortDir;
        }
        if (sa.unitsSold !== sb.unitsSold) {
          return (sa.unitsSold - sb.unitsSold) * sortDir;
        }
        return (
          (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * sortDir
        );
      });

      const pageIds = candidates.slice(skip, skip + query.pageSize).map((c) => c._id);
      const rawDocs =
        pageIds.length > 0
          ? await Product.find({ _id: mongoose.trusted({ $in: pageIds }) })
              .select('-imagePublicId -__v')
              .populate('category', 'name slug')
              .lean()
          : [];
      const docById = new Map(rawDocs.map((doc) => [String(doc._id), doc]));
      const data = pageIds
        .map((id) => docById.get(String(id)))
        .filter(Boolean)
        .map((doc) => withPurchaseStats(doc, statsMap));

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

    const [rawDocs, totalItems] = await Promise.all([
      Product.find(filter)
        .select('-imagePublicId -__v')
        .populate('category', 'name slug')
        .sort({ [query.sortBy]: sortDir })
        .skip(skip)
        .limit(query.pageSize)
        .lean(),
      Product.countDocuments(filter),
    ]);

    const statsMap = await getPurchaseStatsByProductIds(rawDocs.map((d) => d._id));
    const data = rawDocs.map((doc) => withPurchaseStats(doc, statsMap));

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
    const statsMap = await getPurchaseStatsByProductIds([product._id]);
    return withPurchaseStats(product.toJSON(), statsMap);
  }

  async function createProduct(data, validatedImage) {
    const categoryExists = await Category.exists({ _id: data.category });
    if (!categoryExists) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Selected category does not exist');
    }

    let uploaded = { imageUrl: '', imagePublicId: '' };
    if (validatedImage) {
      uploaded = await storeProductImage(validatedImage);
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
      newUpload = await storeProductImage(validatedImage);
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
