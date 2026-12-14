import { isOAuthAvatarChoicePending, User } from '../models/User.js';
import { verifyAuthToken } from '../utils/jwt.js';
import { AppError } from './errorHandler.js';

export function getAuthCookieNames(isProd) {
  return {
    accessCookie: isProd ? '__Host-access_token' : 'access_token',
    mfaCookie: isProd ? '__Host-mfa_token' : 'mfa_token',
  };
}

/**
 * Creates authentication and RBAC authorization middlewares backed by httpOnly cookies.
 */
export function createAuthMiddleware({ envConfig }) {
  const isProd = envConfig.NODE_ENV === 'production';
  const { accessCookie } = getAuthCookieNames(isProd);

  async function resolveUserFromCookie(req) {
    const token = req.cookies?.[accessCookie];
    if (!token) {
      return { error: new AppError(401, 'UNAUTHORIZED', 'Authentication required') };
    }

    let decoded;
    try {
      decoded = verifyAuthToken(token, envConfig.JWT_SECRET, {
        expectedPurpose: 'auth',
      });
    } catch {
      return {
        error: new AppError(401, 'INVALID_TOKEN', 'Session is invalid or expired'),
      };
    }

    const user = await User.findById(decoded.sub).select('+passwordHash');
    if (!user) {
      return { error: new AppError(401, 'UNAUTHORIZED', 'User no longer exists') };
    }
    if (!user.isActive) {
      return {
        error: new AppError(403, 'ACCOUNT_DEACTIVATED', 'Account has been deactivated'),
      };
    }
    if (!user.isVerified) {
      return {
        error: new AppError(
          403,
          'EMAIL_NOT_VERIFIED',
          'Please verify your email address'
        ),
      };
    }
    if (user.tokenVersion !== decoded.tokenVersion) {
      return {
        error: new AppError(401, 'SESSION_REVOKED', 'Session has been invalidated'),
      };
    }

    return {
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        authProvider: user.authProvider || 'local',
        avatarUrl: user.avatarUrl || '',
        oauthAvatarUrl: user.oauthAvatarUrl || '',
        avatarSource: user.avatarSource || 'none',
        needsAvatarChoice: isOAuthAvatarChoicePending(user),
        hasPassword: Boolean(user.passwordHash),
        isVerified: user.isVerified,
        isActive: user.isActive,
        mfaEnabled: user.mfaEnabled,
        mfaMethod: user.mfaMethod,
      },
    };
  }

  async function requireAuth(req, _res, next) {
    try {
      const result = await resolveUserFromCookie(req);
      if (result.error) {
        return next(result.error);
      }
      req.user = result.user;
      return next();
    } catch (err) {
      return next(err);
    }
  }

  async function optionalAuth(req, _res, next) {
    try {
      const result = await resolveUserFromCookie(req);
      if (result.user) {
        req.user = result.user;
      }
      return next();
    } catch {
      return next();
    }
  }

  function requireVerified(req, _res, next) {
    if (!req.user?.isVerified) {
      return next(
        new AppError(403, 'EMAIL_NOT_VERIFIED', 'Please verify your email address')
      );
    }
    return next();
  }

  function requireRole(...allowedRoles) {
    return function roleGuard(req, _res, next) {
      if (!req.user || !allowedRoles.includes(req.user.role)) {
        return next(
          new AppError(403, 'FORBIDDEN', 'Insufficient permissions for this action')
        );
      }
      return next();
    };
  }

  return { requireAuth, optionalAuth, requireVerified, requireRole };
}
