import { AppError } from '../../middleware/errorHandler.js';

/** Determines whether an OAuth user still needs to pick provider photo vs initials. */
export function isOAuthAvatarChoicePending(user) {
  return Boolean(
    user &&
      user.authProvider &&
      user.authProvider !== 'local' &&
      user.oauthAvatarUrl &&
      (user.avatarSource || 'none') === 'none'
  );
}

/** Syncs incoming OAuth provider photo without clobbering a user's custom uploaded avatar. */
export function applyOAuthProviderAvatarSync(user, { provider, avatarUrl }) {
  if (!avatarUrl || user.oauthAvatarUrl === avatarUrl) {
    return false;
  }
  user.oauthAvatarUrl = avatarUrl;
  if (user.avatarSource === provider) {
    user.avatarUrl = avatarUrl;
  }
  return true;
}

/** Transitions avatar state to 'upload' and returns the prior Cloudinary public ID for cleanup. */
export function applyCustomAvatarTransition(user, { nextAvatarUrl, nextPublicId = '' }) {
  const oldPublicId = user.avatarPublicId || '';
  user.avatarUrl = nextAvatarUrl;
  user.avatarPublicId = nextPublicId;
  user.avatarSource = 'upload';
  return { oldPublicId };
}

/** Transitions avatar state to the linked OAuth provider ('google' or 'github'). */
export function applyProviderAvatarChoiceTransition(user) {
  if (!user.oauthAvatarUrl) {
    throw new AppError(
      400,
      'OAUTH_AVATAR_UNAVAILABLE',
      'No OAuth profile photo is available for this account'
    );
  }
  const oldPublicId = user.avatarPublicId || '';
  user.avatarUrl = user.oauthAvatarUrl;
  user.avatarPublicId = '';
  user.avatarSource = user.authProvider === 'github' ? 'github' : 'google';
  return { oldPublicId };
}

/** Transitions avatar state to 'dismissed' (either initial skip or explicit removal). */
export function applyDismissOrRemoveAvatarTransition(user, { clearUrl = false } = {}) {
  const oldPublicId = user.avatarPublicId || '';
  if (clearUrl) {
    user.avatarUrl = '';
    user.avatarPublicId = '';
  }
  user.avatarSource = 'dismissed';
  return { oldPublicId };
}
