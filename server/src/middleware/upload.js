import { fileTypeFromBuffer } from 'file-type';
import multer from 'multer';
import { AppError } from './errorHandler.js';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Inspects file magic bytes and enforces size and strict JPEG/PNG/WebP allowlist.
 */
export async function validateImageBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError(422, 'INVALID_IMAGE_FILE', 'Uploaded image file is empty');
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new AppError(
      422,
      'IMAGE_TOO_LARGE',
      'Image file exceeds 2 MB maximum size'
    );
  }

  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !ALLOWED_IMAGE_MIMES.has(detected.mime)) {
    throw new AppError(
      422,
      'INVALID_IMAGE_FILE',
      'Only valid JPEG, PNG, or WebP images are allowed'
    );
  }

  return { ext: detected.ext, mime: detected.mime };
}

const multerMemory = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
    fields: 10,
    fieldSize: 32 * 1024,
  },
});

/**
 * Express middleware handling single optional 'image' multipart field with magic-byte check.
 */
export function uploadProductImage(req, res, next) {
  const handler = multerMemory.single('image');
  handler(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        return next(
          new AppError(422, 'UPLOAD_ERROR', err.message)
        );
      }
      return next(err);
    }

    if (!req.file) {
      return next();
    }

    try {
      const detected = await validateImageBuffer(req.file.buffer);
      req.validatedImage = {
        buffer: req.file.buffer,
        ...detected,
      };
      return next();
    } catch (validationErr) {
      return next(validationErr);
    }
  });
}
