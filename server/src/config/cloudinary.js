import { v2 as cloudinary } from 'cloudinary';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Creates a Cloudinary image storage adapter using memory-buffered streams.
 */
export function createImageStorage(envConfig) {
  const configured = Boolean(
    envConfig.CLOUDINARY_CLOUD_NAME &&
      envConfig.CLOUDINARY_API_KEY &&
      envConfig.CLOUDINARY_API_SECRET
  );

  if (configured) {
    cloudinary.config({
      cloud_name: envConfig.CLOUDINARY_CLOUD_NAME,
      api_key: envConfig.CLOUDINARY_API_KEY,
      api_secret: envConfig.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }

  async function uploadImage(buffer, opts = {}) {
    if (!configured) {
      throw new AppError(
        503,
        'IMAGE_STORAGE_UNCONFIGURED',
        'Cloudinary image storage is not configured'
      );
    }

    const folder = opts.folder || 'smart_inventory/products';
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'image',
          allowed_formats: ['jpg', 'png', 'webp'],
          transformation: [{ flags: 'strip_profile' }],
        },
        (err, result) => {
          if (err || !result) {
            reject(
              new AppError(502, 'IMAGE_UPLOAD_FAILED', 'Failed to upload product image')
            );
            return;
          }
          resolve({
            imageUrl: result.secure_url,
            imagePublicId: result.public_id,
          });
        }
      );
      stream.end(buffer);
    });
  }

  async function deleteImage(publicId) {
    if (!configured || !publicId) return;
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  }

  return { isConfigured: configured, uploadImage, deleteImage };
}
