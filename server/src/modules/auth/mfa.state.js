import { AppError } from '../../middleware/errorHandler.js';
import { generateNumericOtp, hashToken } from '../../utils/crypto.js';

export const MFA_OTP_TTL_MS = 10 * 60 * 1000;

/**
 * Classifies a user's MFA configuration into an explicit finite state.
 * States: 'disabled' | 'totp_pending' | 'email_active' | 'totp_active'.
 */
export function getMfaState(user) {
  if (!user) return 'disabled';
  if (user.mfaEnabled && user.mfaMethod === 'email') {
    return 'email_active';
  }
  if (user.mfaEnabled && user.mfaMethod === 'totp' && user.mfaTotpSecret) {
    return 'totp_active';
  }
  if (!user.mfaEnabled && user.mfaTotpSecret) {
    return 'totp_pending';
  }
  return 'disabled';
}

function clearOtpChallengeFields(user) {
  user.mfaOtpHash = undefined;
  user.mfaOtpExpires = undefined;
  user.mfaOtpAttempts = 0;
}

/**
 * Initiates an interactive MFA challenge for active Email OTP or TOTP accounts
 * and sets the temporary signed mfa_pending cookie.
 */
export async function initiateMfaChallenge({ user, res, setMfaCookie, mailer }) {
  const mfaState = getMfaState(user);
  if (mfaState !== 'email_active' && mfaState !== 'totp_active') {
    return { mfaRequired: false, mfaMethod: 'none' };
  }

  if (mfaState === 'email_active') {
    const otp = generateNumericOtp(6);
    user.mfaOtpHash = hashToken(otp);
    user.mfaOtpExpires = new Date(Date.now() + MFA_OTP_TTL_MS);
    user.mfaOtpAttempts = 0;
    await user.save();

    await mailer.sendMfaOtpEmail({ to: user.email, name: user.name, otp });
    setMfaCookie(res, user);
    return { mfaRequired: true, mfaMethod: 'email' };
  }

  user.mfaOtpAttempts = 0;
  await user.save();
  setMfaCookie(res, user);
  return { mfaRequired: true, mfaMethod: 'totp' };
}

/** Transitions a user to 'totp_pending' while awaiting authenticator confirmation. */
export function applyMfaTotpPendingTransition(user, encryptedSecret) {
  clearOtpChallengeFields(user);
  user.mfaEnabled = false;
  user.mfaMethod = 'none';
  user.mfaTotpSecret = encryptedSecret;
  user.mfaLastTotpStep = -1;
}

/** Transitions a verified TOTP setup into 'totp_active'. */
export function applyMfaTotpConfirmedTransition(user, timeStep) {
  clearOtpChallengeFields(user);
  user.mfaEnabled = true;
  user.mfaMethod = 'totp';
  user.mfaLastTotpStep = timeStep;
}

/** Transitions user MFA settings cleanly across 'disabled', 'email_active', and 'totp_active'. */
export function applyMfaPreferenceTransition(user, { mfaEnabled, mfaMethod }) {
  if (!mfaEnabled) {
    clearOtpChallengeFields(user);
    user.mfaEnabled = false;
    user.mfaMethod = 'none';
    user.mfaTotpSecret = undefined;
    user.mfaLastTotpStep = -1;
    return 'disabled';
  }

  if (mfaMethod === 'totp') {
    if (!user.mfaTotpSecret) {
      throw new AppError(
        400,
        'TOTP_NOT_INITIALIZED',
        'Complete TOTP setup before enabling TOTP MFA'
      );
    }
    clearOtpChallengeFields(user);
    user.mfaEnabled = true;
    user.mfaMethod = 'totp';
    return 'totp_active';
  }

  clearOtpChallengeFields(user);
  user.mfaEnabled = true;
  user.mfaMethod = 'email';
  return 'email_active';
}
