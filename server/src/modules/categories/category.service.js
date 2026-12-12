import mongoose from 'mongoose';
import { AppError } from '../../middleware/errorHandler.js';
import { Category, slugifyCategory } from '../../models/Category.js';
import { Product } from '../../models/Product.js';

export function createCategoryService() {
  async function listCategories() {
    return Category.find().sort({ name: 1 }).lean();
  }

  async function createCategory({ name, description }) {
    const slug = slugifyCategory(name);
    if (!slug) {
      throw new AppError(422, 'INVALID_CATEGORY_NAME', 'Category name must contain letters or numbers');
    }

    const existing = await Category.findOne({ slug });
    if (existing) {
      throw new AppError(409, 'CATEGORY_EXISTS', 'A category with this name already exists');
    }

    try {
      return await Category.create({ name, slug, description });
    } catch (err) {
      if (err?.code === 11000) {
        throw new AppError(409, 'CATEGORY_EXISTS', 'A category with this name already exists');
      }
      throw err;
    }
  }

  async function updateCategory(id, updates) {
    const category = await Category.findById(id);
    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }

    if (updates.name !== undefined) {
      const nextSlug = slugifyCategory(updates.name);
      if (!nextSlug) {
        throw new AppError(422, 'INVALID_CATEGORY_NAME', 'Category name must contain letters or numbers');
      }
      const conflict = await Category.findOne({
        slug: nextSlug,
        _id: mongoose.trusted({ $ne: id }),
      });
      if (conflict) {
        throw new AppError(409, 'CATEGORY_EXISTS', 'A category with this name already exists');
      }
      category.name = updates.name;
      category.slug = nextSlug;
    }

    if (updates.description !== undefined) {
      category.description = updates.description;
    }

    try {
      await category.save();
    } catch (err) {
      if (err?.code === 11000) {
        throw new AppError(409, 'CATEGORY_EXISTS', 'A category with this name already exists');
      }
      throw err;
    }
    return category;
  }

  async function deleteCategory(id) {
    const category = await Category.findById(id);
    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }

    const inUse = await Product.exists({ category: id });
    if (inUse) {
      throw new AppError(
        409,
        'CATEGORY_IN_USE',
        'Cannot delete a category that has assigned products'
      );
    }

    await category.deleteOne();
  }

  return { listCategories, createCategory, updateCategory, deleteCategory };
}
