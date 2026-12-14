import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { parseEnv } from '../config/env.js';
import { createLogger } from '../config/logger.js';
import { Category, slugifyCategory } from '../models/Category.js';
import { Product } from '../models/Product.js';
import {
  SEED_CATEGORIES,
  buildCatalogSeedOperations,
} from './seedCatalog.data.js';

async function run() {
  const envConfig = parseEnv(process.env);
  const logger = createLogger({ level: 'info' });
  const args = new Set(process.argv.slice(2));
  const resetMode = args.has('--reset');
  const forceProd = args.has('--force');

  if (envConfig.NODE_ENV === 'production' && !forceProd) {
    throw new Error(
      'Refusing to run sample catalog seed in production without explicit --force flag'
    );
  }

  await connectDatabase(envConfig.MONGODB_URI);

  try {
    const categoryIdsBySlug = new Map();

    for (const cat of SEED_CATEGORIES) {
      const slug = slugifyCategory(cat.name);
      const savedCategory = await Category.findOneAndUpdate(
        { slug },
        {
          $setOnInsert: {
            name: cat.name,
            slug,
            description: cat.description,
          },
        },
        { upsert: true, returnDocument: 'after', runValidators: true }
      );
      categoryIdsBySlug.set(slug, savedCategory._id);
    }

    const operations = buildCatalogSeedOperations(categoryIdsBySlug);
    let createdCount = 0;
    let updatedOrSkippedCount = 0;

    for (const op of operations) {
      const updatePayload = resetMode ? { $set: op.doc } : { $setOnInsert: op.doc };
      const res = await Product.findOneAndUpdate(op.filter, updatePayload, {
        upsert: true,
        includeResultMetadata: true,
        runValidators: true,
      });
      if (res?.lastErrorObject?.updatedExisting) {
        updatedOrSkippedCount += 1;
      } else {
        createdCount += 1;
      }
    }

    await Product.syncIndexes();

    logger.info(
      {
        categories: categoryIdsBySlug.size,
        productsCreated: createdCount,
        productsExisting: updatedOrSkippedCount,
        resetMode,
      },
      'STOW sample catalog seed complete'
    );
  } finally {
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error(`Catalog seed failed (${err?.name || 'Error'}): ${err?.message || ''}`);
  process.exit(1);
});
