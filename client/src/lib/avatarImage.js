import { api } from './api.js';

export const ALLOWED_AVATAR_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const MAX_AVATAR_UPLOAD_BYTES = 2 * 1024 * 1024;
const TARGET_AVATAR_DIM = 256;

export function validateAvatarFile(file) {
  if (!file || typeof file.size !== 'number') {
    return { ok: false, error: 'Choose an image file to upload.' };
  }
  if (!ALLOWED_AVATAR_MIMES.has(file.type)) {
    return { ok: false, error: 'Profile photo must be a JPEG, PNG, or WebP image.' };
  }
  if (file.size > MAX_AVATAR_UPLOAD_BYTES) {
    return { ok: false, error: 'Profile photo must be 2 MB or smaller.' };
  }
  return { ok: true, error: '' };
}

async function compressAvatarForUpload(file) {
  if (
    typeof document === 'undefined' ||
    typeof createImageBitmap !== 'function' ||
    file.size <= 160 * 1024
  ) {
    return file;
  }

  let bitmap = null;
  try {
    bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = TARGET_AVATAR_DIM;
    canvas.height = TARGET_AVATAR_DIM;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return file;

    const minSide = Math.min(bitmap.width, bitmap.height);
    const sx = Math.max(0, (bitmap.width - minSide) / 2);
    const sy = Math.max(0, (bitmap.height - minSide) / 2);
    ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, TARGET_AVATAR_DIM, TARGET_AVATAR_DIM);

    // Encode to compact WebP (or JPEG fallback) so even multi-MB PNGs compress cleanly below 512 KB.
    let blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
    let outName = 'avatar.webp';
    if (!blob || blob.size === 0) {
      blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      outName = 'avatar.jpg';
    }
    if (!blob || blob.size === 0 || blob.size > file.size) {
      return file;
    }
    return new File([blob], outName, { type: blob.type });
  } catch {
    return file;
  } finally {
    bitmap?.close?.();
  }
}

export async function uploadAvatarFile(file) {
  const check = validateAvatarFile(file);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const readyFile = await compressAvatarForUpload(file);
  const formData = new FormData();
  formData.append('avatar', readyFile);

  const res = await api.post('/users/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data?.user || null;
}

export async function chooseOAuthAvatar(choice) {
  const res = await api.patch('/users/avatar/choice', { choice });
  return res.data?.user || null;
}

export async function deleteUserAvatar() {
  const res = await api.delete('/users/avatar');
  return res.data?.user || null;
}
