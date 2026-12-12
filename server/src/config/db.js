import mongoose from 'mongoose';

/**
 * Connects Mongoose to MongoDB with filter sanitization, strictQuery, and fail-fast timeouts.
 */
export async function connectDatabase(uri, options = {}) {
  mongoose.set('sanitizeFilter', true);
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
    autoIndex: process.env.NODE_ENV !== 'production',
    ...options,
  });
  return mongoose.connection;
}

/**
 * Cleanly closes the active Mongoose connection.
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
