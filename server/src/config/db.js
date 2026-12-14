import mongoose from 'mongoose';

let pendingConnectPromise = null;

/**
 * Connects Mongoose to MongoDB with filter sanitization, strictQuery, and serverless connection caching.
 */
export async function connectDatabase(uri, options = {}) {
  mongoose.set('sanitizeFilter', true);
  mongoose.set('strictQuery', true);

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!pendingConnectPromise) {
    pendingConnectPromise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 10,
        autoIndex: process.env.NODE_ENV !== 'production',
        ...options,
      })
      .then(() => mongoose.connection)
      .catch((err) => {
        pendingConnectPromise = null;
        throw err;
      });
  }

  return pendingConnectPromise;
}

/**
 * Cleanly closes the active Mongoose connection.
 */
export async function disconnectDatabase() {
  pendingConnectPromise = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
