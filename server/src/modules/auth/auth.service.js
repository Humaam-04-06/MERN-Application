import mongoose from 'mongoose';
import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import { getAuthCookieNames } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { User } from '../../models/User.js';
import {
  decryptSecret,
  encryptSecret,
  generateNumericOtp,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../../utils/crypto.js';
import { signAuthToken, verifyAuthToken } from '../../utils/jwt.js';

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
const MFA_OTP_TTL_MS = 10 * 60 * 1000;
const MAX_MFA_ATTEMPTS = 5;
const DUMMY_BCRYPT_HASH =
  '$2b$12$CwTycUXWue0Thq9StjUM0uJ8hY4x6nM6iS1X/gG9yY8Q/9g4T2RHe';

function parseExpiresMs(expiresIn) {
  const match = String(expiresIn).match(/^(\d+)([smhd])$/);
  if (!match) return 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2]];
  return amount * unit;
}

/**
 * Creates auth domain service encapsulating registration, verification, login, MFA, and recovery.
 */
export function createAuthService({ envConfig, mailer }) {
  const isProd = envConfig.NODE_ENV === 'production';
  const primaryClientOrigin = envConfig.CLIENT_ORIGINS[0];
  const { accessCookie, mfaCookie } = getAuthCookieNames(isProd);

  function setAccessCookie(res, user) {
    const token = signAuthToken(
      {
        sub: user._id.toString(),
        role: user.role,
        tokenVersion: user.tokenVersion,
        purpose: 'auth',
      },
      envConfig.JWT_SECRET,
      envConfig.JWT_EXPIRES_IN
    );

    res.cookie(accessCookie, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: parseExpiresMs(envConfig.JWT_EXPIRES_IN),
    });
  }

  function setMfaCookie(res, user) {
    const token = signAuthToken(
      {
        sub: user._id.toString(),
        role: user.role,
        tokenVersion: user.tokenVersion,
        purpose: 'mfa_pending',
      },
      envConfig.JWT_SECRET,
      '5m'
    );

    res.cookie(mfaCookie, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: 5 * 60 * 1000,
    });
  }

  function clearAuthCookies(res) {
    const baseOpts = {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
    };
    res.clearCookie(accessCookie, baseOpts);
    res.clearCookie(mfaCookie, baseOpts);
  }

  async function register({ name, email, password, phone }) {
    const existing = await User.findOne({ email });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await hashPassword(password);
    const rawToken = generateOpaqueToken();
    const user = await User.create({
      name,
      email,
      phone: phone || '',
      passwordHash,
      role: 'user',
      isVerified: false,
      isActive: true,
      emailVerificationTokenHash: hashToken(rawToken),
      emailVerificationExpires: new Date(Date.now() + VERIFICATION_TTL_MS),
    });

    const verifyUrl = `${primaryClientOrigin}/verify-email?token=${rawToken}`;
    try {
      await mailer.sendVerificationEmail({ to: user.email, name: user.name, verifyUrl });
    } catch (err) {
      await User.deleteOne({ _id: user._id });
      throw err;
    }

    return user.toJSON();
  }

  async function verifyEmail(rawToken) {
    const tokenHash = hashToken(rawToken);
    const user = await User.findOne({
      emailVerificationTokenHash: tokenHash,
    }).select('+emailVerificationExpires');

    if (
      !user ||
      !user.emailVerificationExpires ||
      user.emailVerificationExpires <= new Date()
    ) {
      throw new AppError(
        400,
        'INVALID_VERIFICATION_TOKEN',
        'Verification link is invalid or has expired'
      );
    }

    user.isVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpires = undefined;
    await user.save();

    await mailer.sendVerificationConfirmedEmail({
      to: user.email,
      name: user.name,
      loginUrl: `${primaryClientOrigin}/login`,
    });
  }

  async function resendVerification(email) {
    const user = await User.findOne({ email });
    if (!user || user.isVerified || !user.isActive) {
      return;
    }

    const rawToken = generateOpaqueToken();
    user.emailVerificationTokenHash = hashToken(rawToken);
    user.emailVerificationExpires = new Date(Date.now() + VERIFICATION_TTL_MS);
    await user.save();

    const verifyUrl = `${primaryClientOrigin}/verify-email?token=${rawToken}`;
    await mailer.sendVerificationEmail({ to: user.email, name: user.name, verifyUrl });
  }

  async function login({ email, password }, res) {
    const user = await User.findOne({ email }).select('+passwordHash');
    // Always execute bcrypt compare to prevent timing-based email enumeration
    const hashToCheck = user?.passwordHash || DUMMY_BCRYPT_HASH;
    const passwordOk = await verifyPassword(password, hashToCheck);

    if (!user || !passwordOk) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DEACTIVATED', 'Account has been deactivated');
    }

    if (!user.isVerified) {
      throw new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please verify your email address before logging in'
      );
    }

    if (user.mfaEnabled && user.mfaMethod !== 'none') {
      if (user.mfaMethod === 'email') {
        const otp = generateNumericOtp(6);
        user.mfaOtpHash = hashToken(otp);
        user.mfaOtpExpires = new Date(Date.now() + MFA_OTP_TTL_MS);
        user.mfaOtpAttempts = 0;
        await user.save();

        await mailer.sendMfaOtpEmail({ to: user.email, name: user.name, otp });
      } else {
        user.mfaOtpAttempts = 0;
        await user.save();
      }

      setMfaCookie(res, user);
      return { mfaRequired: true, mfaMethod: user.mfaMethod };
    }

    setAccessCookie(res, user);
    return { mfaRequired: false, user: user.toJSON() };
  }

  async function verifyMfa(req, res, code) {
    const pendingToken = req.cookies?.[mfaCookie];
    if (!pendingToken) {
      throw new AppError(401, 'MFA_SESSION_MISSING', 'MFA session expired or missing');
    }

    let decoded;
    try {
      decoded = verifyAuthToken(pendingToken, envConfig.JWT_SECRET, {
        expectedPurpose: 'mfa_pending',
      });
    } catch {
      throw new AppError(401, 'MFA_SESSION_INVALID', 'MFA session expired or invalid');
    }

    // Atomic attempt claim prevents concurrent brute-force races
    const claimed = await User.findOneAndUpdate(
      {
        _id: decoded.sub,
        isActive: true,
        isVerified: true,
        tokenVersion: decoded.tokenVersion,
        mfaOtpAttempts: mongoose.trusted({ $lt: MAX_MFA_ATTEMPTS }),
      },
      { $inc: { mfaOtpAttempts: 1 } },
      { returnDocument: 'after' }
    ).select('+mfaOtpHash +mfaOtpExpires +mfaOtpAttempts +mfaTotpSecret +mfaLastTotpStep');

    if (!claimed) {
      throw new AppError(401, 'MFA_LOCKED', 'MFA session unavailable or locked');
    }

    let isValid = false;
    let verifiedTotpStep = null;

    if (claimed.mfaMethod === 'email') {
      const notExpired = claimed.mfaOtpExpires && claimed.mfaOtpExpires > new Date();
      isValid = Boolean(
        notExpired && claimed.mfaOtpHash && claimed.mfaOtpHash === hashToken(code)
      );
    } else if (claimed.mfaMethod === 'totp' && claimed.mfaTotpSecret) {
      const secret = decryptSecret(
        claimed.mfaTotpSecret,
        envConfig.MFA_ENCRYPTION_KEY
      );
      const totpResult = await verifyTotp({ token: code, secret });
      const step = Number(totpResult?.timeStep);
      isValid = Boolean(
        totpResult?.valid &&
          Number.isFinite(step) &&
          step > (claimed.mfaLastTotpStep ?? -1)
      );
      if (isValid) {
        verifiedTotpStep = step;
      }
    }

    if (!isValid) {
      if (claimed.mfaOtpAttempts >= MAX_MFA_ATTEMPTS) {
        await User.updateOne(
          { _id: claimed._id },
          { $unset: { mfaOtpHash: 1, mfaOtpExpires: 1 } }
        );
      }
      throw new AppError(401, 'INVALID_MFA_CODE', 'Invalid or expired verification code');
    }

    const successUpdate = {
      $set: {
        mfaOtpAttempts: 0,
        ...(verifiedTotpStep !== null ? { mfaLastTotpStep: verifiedTotpStep } : {}),
      },
      $unset: { mfaOtpHash: 1, mfaOtpExpires: 1 },
    };
    await User.updateOne({ _id: claimed._id }, successUpdate);

    res.clearCookie(mfaCookie, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
    });
    setAccessCookie(res, claimed);
    return claimed.toJSON();
  }

  async function setupTotp(userId) {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const secret = generateSecret();
    user.mfaTotpSecret = encryptSecret(secret, envConfig.MFA_ENCRYPTION_KEY);
    user.mfaOtpAttempts = 0;
    user.mfaLastTotpStep = -1;
    await user.save();

    const otpauthUri = generateURI({
      issuer: 'SmartInventory',
      label: user.email,
      secret,
    });
    return { otpauthUri };
  }

  async function confirmTotp(userId, code) {
    const claimed = await User.findOneAndUpdate(
      {
        _id: userId,
        isActive: true,
        isVerified: true,
        mfaOtpAttempts: mongoose.trusted({ $lt: MAX_MFA_ATTEMPTS }),
      },
      { $inc: { mfaOtpAttempts: 1 } },
      { returnDocument: 'after' }
    ).select('+mfaTotpSecret +mfaLastTotpStep');

    if (!claimed || !claimed.mfaTotpSecret) {
      throw new AppError(
        400,
        'TOTP_NOT_INITIALIZED',
        'TOTP setup unavailable or locked'
      );
    }

    const secret = decryptSecret(
      claimed.mfaTotpSecret,
      envConfig.MFA_ENCRYPTION_KEY
    );
    const result = await verifyTotp({ token: code, secret });
    const step = Number(result?.timeStep);
    if (!result?.valid || !Number.isFinite(step) || step <= (claimed.mfaLastTotpStep ?? -1)) {
      throw new AppError(400, 'INVALID_TOTP_CODE', 'Invalid authenticator code');
    }

    claimed.mfaEnabled = true;
    claimed.mfaMethod = 'totp';
    claimed.mfaOtpAttempts = 0;
    claimed.mfaLastTotpStep = step;
    await claimed.save();
    return { mfaEnabled: true, mfaMethod: 'totp' };
  }

  async function logout(req, res) {
    const token = req.cookies?.[accessCookie];
    if (token) {
      try {
        const decoded = verifyAuthToken(token, envConfig.JWT_SECRET, {
          expectedPurpose: 'auth',
        });
        await User.updateOne(
          { _id: decoded.sub, tokenVersion: decoded.tokenVersion },
          { $inc: { tokenVersion: 1 } }
        );
      } catch {
        // Ignore invalid/expired token on logout; still clear browser cookies
      }
    }
    clearAuthCookies(res);
  }

  async function forgotPassword(email) {
    const user = await User.findOne({ email });
    if (!user || !user.isActive) {
      return;
    }

    const rawToken = generateOpaqueToken();
    user.passwordResetTokenHash = hashToken(rawToken);
    user.passwordResetExpires = new Date(Date.now() + RESET_TTL_MS);
    await user.save();

    const resetUrl = `${primaryClientOrigin}/reset-password?token=${rawToken}`;
    await mailer.sendPasswordResetEmail({ to: user.email, name: user.name, resetUrl });
  }

  async function resetPassword(rawToken, newPassword, res) {
    const tokenHash = hashToken(rawToken);
    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
    }).select('+passwordResetExpires');

    if (
      !user ||
      !user.passwordResetExpires ||
      user.passwordResetExpires <= new Date()
    ) {
      throw new AppError(
        400,
        'INVALID_RESET_TOKEN',
        'Password reset link is invalid or has expired'
      );
    }

    user.passwordHash = await hashPassword(newPassword);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpires = undefined;
    user.tokenVersion += 1;
    await user.save();

    clearAuthCookies(res);
    await mailer.sendPasswordChangedEmail({ to: user.email, name: user.name });
  }

  return {
    register,
    verifyEmail,
    resendVerification,
    login,
    verifyMfa,
    setupTotp,
    confirmTotp,
    logout,
    clearAuthCookies,
    setAccessCookie,
    setMfaCookie,
    forgotPassword,
    resetPassword,
  };
}
