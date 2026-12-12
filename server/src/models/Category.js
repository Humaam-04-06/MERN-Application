import mongoose from 'mongoose';

export function slugifyCategory(value) {
  if (typeof value !== 'string') return '';
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      minlength: [2, 'Category name must be at least 2 characters'],
      maxlength: [80, 'Category name cannot exceed 80 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Category slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Category slug must contain alphanumeric characters'],
      default: function defaultSlug() {
        return slugifyCategory(this.name);
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
  },
  { timestamps: true }
);

categorySchema.pre('validate', function syncSlug() {
  if (this.name && (!this.slug || this.isModified('name'))) {
    this.slug = slugifyCategory(this.name);
  }
});

export const Category =
  mongoose.models.Category || mongoose.model('Category', categorySchema);
