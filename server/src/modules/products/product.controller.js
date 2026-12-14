import { AppError } from '../../middleware/errorHandler.js';
import { applyCatalogCacheHeaders } from '../../utils/cacheHeaders.js';

export function createProductController(productService) {
  return {
    list: async (req, res, next) => {
      try {
        const result = await productService.listProducts(req.validated.query, {
          isAdmin: req.user?.role === 'admin',
        });
        applyCatalogCacheHeaders(req, res);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    getById: async (req, res, next) => {
      try {
        const product = await productService.getProductById(
          req.validated.params.id,
          { isAdmin: req.user?.role === 'admin' }
        );
        applyCatalogCacheHeaders(req, res);
        res.status(200).json({ product });
      } catch (err) {
        next(err);
      }
    },

    create: async (req, res, next) => {
      try {
        const product = await productService.createProduct(
          req.body,
          req.validatedImage
        );
        res.status(201).json({ product });
      } catch (err) {
        next(err);
      }
    },

    update: async (req, res, next) => {
      try {
        const hasBodyFields = Object.keys(req.body || {}).length > 0;
        if (!hasBodyFields && !req.validatedImage) {
          return next(
            new AppError(
              422,
              'VALIDATION_ERROR',
              'Provide at least one field or an image to update'
            )
          );
        }
        const product = await productService.updateProduct(
          req.validated.params.id,
          req.body,
          req.validatedImage
        );
        return res.status(200).json({ product });
      } catch (err) {
        return next(err);
      }
    },

    remove: async (req, res, next) => {
      try {
        await productService.deleteProduct(req.validated.params.id);
        res.status(200).json({ message: 'Product deleted successfully' });
      } catch (err) {
        next(err);
      }
    },
  };
}
