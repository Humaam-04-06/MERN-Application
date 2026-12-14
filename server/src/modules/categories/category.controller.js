import { applyCatalogCacheHeaders } from '../../utils/cacheHeaders.js';

export function createCategoryController(categoryService) {
  return {
    list: async (req, res, next) => {
      try {
        const categories = await categoryService.listCategories();
        applyCatalogCacheHeaders(req, res);
        res.status(200).json({ categories });
      } catch (err) {
        next(err);
      }
    },

    create: async (req, res, next) => {
      try {
        const category = await categoryService.createCategory(req.body);
        res.status(201).json({ category });
      } catch (err) {
        next(err);
      }
    },

    update: async (req, res, next) => {
      try {
        const category = await categoryService.updateCategory(
          req.validated.params.id,
          req.body
        );
        res.status(200).json({ category });
      } catch (err) {
        next(err);
      }
    },

    remove: async (req, res, next) => {
      try {
        await categoryService.deleteCategory(req.validated.params.id);
        res.status(200).json({ message: 'Category deleted successfully' });
      } catch (err) {
        next(err);
      }
    },
  };
}
