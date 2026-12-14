import { getAuthCookieNames } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { User } from '../../models/User.js';
import { hashPassword, verifyPassword } from '../../utils/crypto.js';
import { signAuthToken } from '../../utils/jwt.js';

const MAX_INLINE_AVATAR_BYTES = 512 * 1024;

function parseExpiresMs(expiresIn) {
  const match = String(expiresIn).match(/^(\d+)([smhd])$/);
  if (!match) return 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2]];
  return amount * unit;
}

export function createUserService({ envConfig, mailer, imageStorage, logger }) {
  const isProd = envConfig.NODE_ENV === 'production';
  const { accessCookie } = getAuthCookieNames(isProd);

  async function safeDeleteAvatar(publicId) {
    if (!publicId || !imageStorage?.deleteImage) return;
    try {
      await imageStorage.deleteImage(publicId);
    } catch (err) {
      logger?.warn(
        { publicId, errMessage: err?.message },
        'Failed to delete user avatar from storage'
      );
    }
  }

  function rotateAccessCookie(res, user) {
    const rotatedToken = signAuthToken(
      {
        sub: user._id.toString(),
        role: user.role,
        tokenVersion: user.tokenVersion,
        purpose: 'auth',
      },
      envConfig.JWT_SECRET,
      envConfig.JWT_EXPIRES_IN
    );

    res.cookie(accessCookie, rotatedToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: parseExpiresMs(envConfig.JWT_EXPIRES_IN),
    });
  }

  async function updateProfile(userId, updates) {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    if (updates.name !== undefined) user.name = updates.name;
    if (updates.phone !== undefined) user.phone = updates.phone;
    await user.save();
    return user.toJSON();
  }

  async function uploadAvatar(userId, validatedImage) {
    if (!validatedImage?.buffer || !validatedImage?.mime) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Please upload a valid JPEG, PNG, or WebP photo');
    }

    const user = await User.findById(userId).select('+avatarPublicId');
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const oldPublicId = user.avatarPublicId;
    let nextAvatarUrl = '';
    let nextPublicId = '';

    if (imageStorage?.isConfigured) {
      const uploaded = await imageStorage.uploadImage(validatedImage.buffer, {
        mime: validatedImage.mime,
        ext: validatedImage.ext,
        folder: 'smart_inventory/avatars',
      });
      nextAvatarUrl = uploaded.imageUrl;
      nextPublicId = uploaded.imagePublicId || '';
    } else {
      if (validatedImage.buffer.length > MAX_INLINE_AVATAR_BYTES) {
        throw new AppError(
          422,
          'IMAGE_TOO_LARGE',
          'Profile photo exceeds 512 KB limit; please choose a smaller image'
        );
      }
      nextAvatarUrl = `data:${validatedImage.mime};base64,${validatedImage.buffer.toString('base64')}`;
    }

    user.avatarUrl = nextAvatarUrl;
    user.avatarPublicId = nextPublicId;
    user.avatarSource = 'upload';
    try {
      await user.save();
    } catch (err) {
      await safeDeleteAvatar(nextPublicId);
      throw err;
    }

    if (oldPublicId && oldPublicId !== nextPublicId) {
      await safeDeleteAvatar(oldPublicId);
    }

    return user.toJSON();
  }

  async function setAvatarChoice(userId, { choice }) {
    const user = await User.findById(userId).select('+avatarPublicId');
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    if (choice === 'provider') {
      if (!user.oauthAvatarUrl) {
        throw new AppError(
          400,
          'OAUTH_AVATAR_UNAVAILABLE',
          'No OAuth profile photo is available for this account'
        );
      }
      const oldPublicId = user.avatarPublicId;
      user.avatarUrl = user.oauthAvatarUrl;
      user.avatarPublicId = '';
      user.avatarSource = user.authProvider === 'github' ? 'github' : 'google';
      await user.save();
      await safeDeleteAvatar(oldPublicId);
      return user.toJSON();
    }

    user.avatarSource = 'dismissed';
    await user.save();
    return user.toJSON();
  }

  async function removeAvatar(userId) {
    const user = await User.findById(userId).select('+avatarPublicId');
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const oldPublicId = user.avatarPublicId;
    user.avatarUrl = '';
    user.avatarPublicId = '';
    user.avatarSource = 'dismissed';
    await user.save();
    await safeDeleteAvatar(oldPublicId);
    return user.toJSON();
  }

  async function changePassword(userId, { currentPassword, newPassword }, res) {
    const user = await User.findById(userId).select('+passwordHash');
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    if (!user.passwordHash) {
      throw new AppError(
        400,
        'PASSWORD_NOT_SET',
        'No local password is set on this account. Use Forgot Password to create one.'
      );
    }

    const matches = await verifyPassword(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError(
        401,
        'INVALID_CURRENT_PASSWORD',
        'Current password is incorrect'
      );
    }

    user.passwordHash = await hashPassword(newPassword);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpires = undefined;
    user.mfaOtpHash = undefined;
    user.mfaOtpExpires = undefined;
    user.mfaOtpAttempts = 0;
    user.tokenVersion += 1;
    await user.save();

    rotateAccessCookie(res, user);

    try {
      await mailer.sendPasswordChangedEmail({ to: user.email, name: user.name });
    } catch (mailErr) {
      logger?.warn(
        { userId, errMessage: mailErr?.message },
        'Password changed email failed'
      );
    }
  }

  async function updateMfa(
    userId,
    { mfaEnabled, mfaMethod, currentPassword },
    res
  ) {
    const user = await User.findById(userId).select(
      '+passwordHash +mfaTotpSecret'
    );
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    if (!user.passwordHash) {
      throw new AppError(
        400,
        'PASSWORD_NOT_SET',
        'Set a local password via Forgot Password before changing 2FA settings'
      );
    }

    const matches = await verifyPassword(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError(
        401,
        'INVALID_CURRENT_PASSWORD',
        'Current password is incorrect'
      );
    }

    if (!mfaEnabled) {
      user.mfaEnabled = false;
      user.mfaMethod = 'none';
      user.mfaOtpHash = undefined;
      user.mfaOtpExpires = undefined;
      user.mfaOtpAttempts = 0;
      user.mfaTotpSecret = undefined;
      user.mfaLastTotpStep = -1;
    } else if (mfaMethod === 'totp') {
      if (!user.mfaTotpSecret) {
        throw new AppError(
          400,
          'TOTP_NOT_INITIALIZED',
          'Complete TOTP setup before enabling TOTP MFA'
        );
      }
      user.mfaEnabled = true;
      user.mfaMethod = 'totp';
    } else {
      user.mfaEnabled = true;
      user.mfaMethod = 'email';
    }

    user.tokenVersion += 1;
    await user.save();
    rotateAccessCookie(res, user);
    return user.toJSON();
  }

  return {
    updateProfile,
    uploadAvatar,
    setAvatarChoice,
    removeAvatar,
    changePassword,
    updateMfa,
  };
}
