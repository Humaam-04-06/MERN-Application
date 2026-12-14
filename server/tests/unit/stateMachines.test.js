import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { User } from '../../src/models/User.js';
import {
  applyMfaPreferenceTransition,
  applyMfaTotpConfirmedTransition,
  applyMfaTotpPendingTransition,
  getMfaState,
} from '../../src/modules/auth/mfa.state.js';
import {
  applyCustomAvatarTransition,
  applyDismissOrRemoveAvatarTransition,
  applyOAuthProviderAvatarSync,
  applyProviderAvatarChoiceTransition,
  isOAuthAvatarChoicePending,
} from '../../src/modules/users/avatar.state.js';

describe('Phase M4 Backend explicit MFA & Avatar state machines (unit)', () => {
  describe('MFA state machine & schema invariants', () => {
    it('classifies disabled, totp_pending, email_active, and totp_active states strictly', () => {
      expect(getMfaState({ mfaEnabled: false, mfaMethod: 'none' })).toBe('disabled');
      expect(
        getMfaState({ mfaEnabled: false, mfaMethod: 'none', mfaTotpSecret: 'enc_secret' })
      ).toBe('totp_pending');
      expect(getMfaState({ mfaEnabled: true, mfaMethod: 'email' })).toBe('email_active');
      expect(
        getMfaState({ mfaEnabled: true, mfaMethod: 'totp', mfaTotpSecret: 'enc_secret' })
      ).toBe('totp_active');
      // Broken missing-secret TOTP cannot report active
      expect(getMfaState({ mfaEnabled: true, mfaMethod: 'totp', mfaTotpSecret: '' })).toBe('disabled');
    });

    it('enforces valid MFA transitions and rejects invalid User MFA invariants in schema validation', async () => {
      const user = {
        mfaEnabled: false,
        mfaMethod: 'none',
        mfaOtpHash: 'stale',
        mfaOtpExpires: new Date(),
        mfaOtpAttempts: 2,
        mfaTotpSecret: undefined,
        mfaLastTotpStep: -1,
      };

      expect(() =>
        applyMfaPreferenceTransition(user, { mfaEnabled: true, mfaMethod: 'totp' })
      ).toThrow(/complete totp setup/i);

      applyMfaTotpPendingTransition(user, 'enc_secret_val');
      expect(getMfaState(user)).toBe('totp_pending');

      applyMfaTotpConfirmedTransition(user, 42);
      expect(getMfaState(user)).toBe('totp_active');
      expect(user.mfaLastTotpStep).toBe(42);

      applyMfaPreferenceTransition(user, { mfaEnabled: false, mfaMethod: 'none' });
      expect(getMfaState(user)).toBe('disabled');
      expect(user.mfaTotpSecret).toBeUndefined();
      expect(user.mfaOtpHash).toBeUndefined();

      const invalidUser = new User({
        name: 'Bad MFA State',
        email: 'badmfa@example.com',
        passwordHash: '$2a$12$abcdefghijklmnopqrstuv',
        mfaEnabled: true,
        mfaMethod: 'none',
      });
      await expect(invalidUser.validate()).rejects.toThrow(/mfaMethod/i);

      const inconsistentMethodUser = new User({
        _id: new mongoose.Types.ObjectId(),
        name: 'Bad Disabled MFA',
        email: 'badmfa2@example.com',
        passwordHash: '$2a$12$abcdefghijklmnopqrstuv',
        mfaEnabled: false,
        mfaMethod: 'email',
      });
      await expect(inconsistentMethodUser.validate()).rejects.toThrow(/mfaEnabled/i);
    });
  });

  describe('OAuth & custom Avatar state transitions', () => {
    it('tracks choice pending -> provider -> upload -> dismissed and syncs OAuth image updates cleanly', () => {
      const user = {
        authProvider: 'google',
        oauthAvatarUrl: 'https://lh3.googleusercontent.com/a/1',
        avatarUrl: '',
        avatarPublicId: '',
        avatarSource: 'none',
      };
      expect(isOAuthAvatarChoicePending(user)).toBe(true);

      applyProviderAvatarChoiceTransition(user);
      expect(user.avatarSource).toBe('google');
      expect(user.avatarUrl).toBe('https://lh3.googleusercontent.com/a/1');
      expect(isOAuthAvatarChoicePending(user)).toBe(false);

      // Sync updates avatarUrl only while avatarSource matches provider
      applyOAuthProviderAvatarSync(user, {
        provider: 'google',
        avatarUrl: 'https://lh3.googleusercontent.com/a/2',
      });
      expect(user.avatarUrl).toBe('https://lh3.googleusercontent.com/a/2');

      const { oldPublicId: prev1 } = applyCustomAvatarTransition(user, {
        nextAvatarUrl: 'https://res.cloudinary.com/demo/image/upload/custom.png',
        nextPublicId: 'smart_inventory/avatars/u1',
      });
      expect(prev1).toBe('');
      expect(user.avatarSource).toBe('upload');

      // Provider sync updates oauthAvatarUrl backup without overwriting user's custom upload
      applyOAuthProviderAvatarSync(user, {
        provider: 'google',
        avatarUrl: 'https://lh3.googleusercontent.com/a/3',
      });
      expect(user.oauthAvatarUrl).toBe('https://lh3.googleusercontent.com/a/3');
      expect(user.avatarUrl).toBe('https://res.cloudinary.com/demo/image/upload/custom.png');

      const { oldPublicId: prev2 } = applyDismissOrRemoveAvatarTransition(user, { clearUrl: true });
      expect(prev2).toBe('smart_inventory/avatars/u1');
      expect(user.avatarUrl).toBe('');
      expect(user.avatarSource).toBe('dismissed');
    });
  });
});
