import crypto from 'node:crypto';
import { isSafePublicHttpsUrl, User } from '../../models/User.js';
import { generateNumericOtp, hashToken } from '../../utils/crypto.js';
import { signAuthToken, verifyAuthToken } from '../../utils/jwt.js';

const MFA_OTP_TTL_MS = 10 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const OUTBOUND_TIMEOUT_MS = 8_000;
const VALID_PROVIDERS = new Set(['google', 'github']);

function timingSafeStringEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizeDisplayName(rawName, email) {
  const cleaned = String(rawName || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  if (cleaned.length >= 2) return cleaned.slice(0, 80);
  const localPart = String(email || '')
    .split('@')[0]
    .replace(/[^a-zA-Z0-9 ._-]/g, ' ')
    .trim();
  if (localPart.length >= 2) return localPart.slice(0, 80);
  return 'STOW Member';
}

function sanitizeOAuthAvatarUrl(rawUrl) {
  if (!isSafePublicHttpsUrl(rawUrl, 500)) return '';
  return rawUrl.trim();
}

function sanitizeReturnTo(rawFrom, role = 'user') {
  const fallback = role === 'admin' ? '/admin' : '/dashboard';
  if (typeof rawFrom !== 'string') return fallback;
  const candidate = rawFrom.trim();
  if (
    candidate.length === 0 ||
    candidate.length > 200 ||
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('\\') ||
    // Reject control chars and percent-encoded slash/backslash bypass tricks
    /[\x00-\x1f\x7f]|%2f|%5c/i.test(candidate)
  ) {
    return fallback;
  }
  if (candidate.startsWith('/admin') && role !== 'admin') {
    return '/dashboard';
  }
  return candidate;
}

function createAbortSignal() {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(OUTBOUND_TIMEOUT_MS);
  }
  return undefined;
}

/**
 * Creates Google and GitHub OAuth 2.0 Authorization Code flows with PKCE & CSRF state protection.
 */
export function createOAuthService({ envConfig, authService, mailer, logger, fetchFn = fetch }) {
  const isProd = envConfig.NODE_ENV === 'production';
  const primaryClientOrigin = envConfig.CLIENT_ORIGINS[0];
  const callbackBase = envConfig.OAUTH_CALLBACK_BASE_URL || primaryClientOrigin;
  const stateCookieName = isProd ? '__Host-oauth_state' : 'oauth_state';

  function getProviderStatus() {
    return {
      google: Boolean(envConfig.GOOGLE_CLIENT_ID && envConfig.GOOGLE_CLIENT_SECRET),
      github: Boolean(envConfig.GITHUB_CLIENT_ID && envConfig.GITHUB_CLIENT_SECRET),
    };
  }

  function loginErrorRedirect(res, code) {
    res.set('Cache-Control', 'no-store');
    return res.redirect(
      302,
      `${primaryClientOrigin}/login?oauthError=${encodeURIComponent(code)}`
    );
  }

  function clearStateCookie(res) {
    res.clearCookie(stateCookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
    });
  }

  function getCallbackUri(provider) {
    return `${callbackBase}/api/auth/oauth/${provider}/callback`;
  }

  async function startOAuth(provider, req, res) {
    res.set('Cache-Control', 'no-store');

    if (!VALID_PROVIDERS.has(provider)) {
      return loginErrorRedirect(res, 'provider_unavailable');
    }

    const status = getProviderStatus();
    if (!status[provider]) {
      return loginErrorRedirect(res, 'provider_unavailable');
    }

    const state = crypto.randomBytes(24).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');
    const returnTo =
      typeof req?.query?.from === 'string'
        ? sanitizeReturnTo(req.query.from, 'admin')
        : '';

    const signedState = signAuthToken(
      {
        state,
        codeVerifier,
        provider,
        returnTo,
        purpose: 'oauth_state',
      },
      envConfig.CSRF_SECRET,
      '10m'
    );

    res.cookie(stateCookieName, signedState, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: OAUTH_STATE_TTL_MS,
    });

    if (provider === 'google') {
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', envConfig.GOOGLE_CLIENT_ID);
      authUrl.searchParams.set('redirect_uri', getCallbackUri('google'));
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid email profile');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      authUrl.searchParams.set('prompt', 'select_account');
      return res.redirect(302, authUrl.toString());
    }

    const authUrl = new URL('https://github.com/login/oauth/authorize');
    authUrl.searchParams.set('client_id', envConfig.GITHUB_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', getCallbackUri('github'));
    authUrl.searchParams.set('scope', 'read:user user:email');
    authUrl.searchParams.set('state', state);
    return res.redirect(302, authUrl.toString());
  }

  async function exchangeGoogleProfile(code, codeVerifier) {
    const tokenRes = await fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: envConfig.GOOGLE_CLIENT_ID,
        client_secret: envConfig.GOOGLE_CLIENT_SECRET,
        redirect_uri: getCallbackUri('google'),
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }).toString(),
      signal: createAbortSignal(),
    });
    if (!tokenRes?.ok) {
      throw new Error('GOOGLE_TOKEN_EXCHANGE_FAILED');
    }
    const tokenData = await tokenRes.json();
    if (!tokenData?.access_token) {
      throw new Error('GOOGLE_TOKEN_MISSING');
    }

    const userRes = await fetchFn('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: createAbortSignal(),
    });
    if (!userRes?.ok) {
      throw new Error('GOOGLE_USERINFO_FAILED');
    }
    const profile = await userRes.json();
    if (!profile?.sub || !profile?.email || profile.email_verified !== true) {
      return { unverified: true };
    }

    return {
      providerId: String(profile.sub),
      email: String(profile.email).trim().toLowerCase(),
      name: sanitizeDisplayName(profile.name, profile.email),
      avatarUrl: sanitizeOAuthAvatarUrl(profile.picture),
    };
  }

  async function exchangeGitHubProfile(code) {
    const tokenRes = await fetchFn('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        code,
        client_id: envConfig.GITHUB_CLIENT_ID,
        client_secret: envConfig.GITHUB_CLIENT_SECRET,
        redirect_uri: getCallbackUri('github'),
      }).toString(),
      signal: createAbortSignal(),
    });
    if (!tokenRes?.ok) {
      throw new Error('GITHUB_TOKEN_EXCHANGE_FAILED');
    }
    const tokenData = await tokenRes.json();
    if (!tokenData?.access_token) {
      throw new Error('GITHUB_TOKEN_MISSING');
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'STOW-MERN-App',
    };

    const [userRes, emailsRes] = await Promise.all([
      fetchFn('https://api.github.com/user', { headers: ghHeaders, signal: createAbortSignal() }),
      fetchFn('https://api.github.com/user/emails?per_page=100', {
        headers: ghHeaders,
        signal: createAbortSignal(),
      }),
    ]);

    if (!userRes?.ok || !emailsRes?.ok) {
      throw new Error('GITHUB_PROFILE_FAILED');
    }

    const ghUser = await userRes.json();
    const ghEmails = await emailsRes.json();
    if (!ghUser?.id || !Array.isArray(ghEmails)) {
      throw new Error('GITHUB_PROFILE_MALFORMED');
    }

    const verifiedPrimary =
      ghEmails.find((entry) => entry?.primary && entry?.verified && entry?.email) ||
      ghEmails.find((entry) => entry?.verified && entry?.email);

    if (!verifiedPrimary?.email) {
      return { unverified: true };
    }

    const normalizedEmail = String(verifiedPrimary.email).trim().toLowerCase();
    return {
      providerId: String(ghUser.id),
      email: normalizedEmail,
      name: sanitizeDisplayName(ghUser.name || ghUser.login, normalizedEmail),
      avatarUrl: sanitizeOAuthAvatarUrl(ghUser.avatar_url),
    };
  }

  async function handleCallback(provider, req, res) {
    res.set('Cache-Control', 'no-store');
    const rawCookie = req.cookies?.[stateCookieName];
    clearStateCookie(res);

    if (!VALID_PROVIDERS.has(provider) || !getProviderStatus()[provider]) {
      return loginErrorRedirect(res, 'provider_unavailable');
    }

    if (req.query?.error) {
      return loginErrorRedirect(res, 'cancelled');
    }

    const code = typeof req.query?.code === 'string' ? req.query.code : '';
    const state = typeof req.query?.state === 'string' ? req.query.state : '';

    if (!rawCookie || !code || !state) {
      return loginErrorRedirect(res, 'invalid_state');
    }

    let decoded;
    try {
      decoded = verifyAuthToken(rawCookie, envConfig.CSRF_SECRET, {
        expectedPurpose: 'oauth_state',
      });
    } catch {
      return loginErrorRedirect(res, 'invalid_state');
    }

    if (
      decoded.provider !== provider ||
      !timingSafeStringEquals(state, decoded.state)
    ) {
      return loginErrorRedirect(res, 'invalid_state');
    }

    let identity;
    try {
      identity =
        provider === 'google'
          ? await exchangeGoogleProfile(code, decoded.codeVerifier)
          : await exchangeGitHubProfile(code);
    } catch (err) {
      logger?.warn(
        { provider, errMessage: err?.message },
        'OAuth provider callback exchange failed'
      );
      return loginErrorRedirect(res, 'oauth_failed');
    }

    if (identity?.unverified) {
      return loginErrorRedirect(res, 'unverified_email');
    }

    const providerField = provider === 'google' ? 'googleId' : 'githubId';
    let user =
      (await User.findOne({ [providerField]: identity.providerId }).select(
        '+passwordHash +googleId +githubId'
      )) ||
      (await User.findOne({ email: identity.email }).select(
        '+passwordHash +googleId +githubId'
      ));

    let shouldSendWelcome = false;

    if (user) {
      if (!user.isActive) {
        return loginErrorRedirect(res, 'account_deactivated');
      }
      if (user[providerField] && user[providerField] !== identity.providerId) {
        return loginErrorRedirect(res, 'account_conflict');
      }
      let dirty = false;
      if (!user[providerField]) {
        user[providerField] = identity.providerId;
        dirty = true;
      }
      if (identity.avatarUrl && user.oauthAvatarUrl !== identity.avatarUrl) {
        user.oauthAvatarUrl = identity.avatarUrl;
        if (user.avatarSource === provider) {
          user.avatarUrl = identity.avatarUrl;
        }
        dirty = true;
      }
      if (!user.isVerified) {
        // Prevent pre-hijacking: wipe attacker-submitted local password from unverified signup
        user.isVerified = true;
        user.authProvider = provider;
        user.passwordHash = undefined;
        user.emailVerificationTokenHash = undefined;
        user.emailVerificationExpires = undefined;
        user.tokenVersion += 1;
        dirty = true;
        shouldSendWelcome = true;
      }
      if (dirty) {
        await user.save();
      }
    } else {
      user = await User.create({
        name: identity.name,
        email: identity.email,
        role: 'user',
        authProvider: provider,
        [providerField]: identity.providerId,
        oauthAvatarUrl: identity.avatarUrl || '',
        avatarSource: 'none',
        isVerified: true,
        isActive: true,
      });
      shouldSendWelcome = true;
    }

    if (shouldSendWelcome && mailer?.sendWelcomeEmail) {
      try {
        await mailer.sendWelcomeEmail({
          to: user.email,
          name: user.name,
          provider,
          dashboardUrl: `${primaryClientOrigin}/dashboard`,
        });
      } catch (err) {
        logger?.warn(
          { provider, errMessage: err?.message },
          'OAuth welcome email delivery failed'
        );
      }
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

      authService.setMfaCookie(res, user);
      return res.redirect(
        302,
        `${primaryClientOrigin}/login?mfa=pending&method=${encodeURIComponent(user.mfaMethod)}`
      );
    }

    authService.setAccessCookie(res, user);
    const destination = decoded.returnTo
      ? sanitizeReturnTo(decoded.returnTo, user.role)
      : user.role === 'admin'
        ? '/admin'
        : '/dashboard';
    return res.redirect(302, `${primaryClientOrigin}${destination}`);
  }

  return {
    getProviderStatus,
    startOAuth,
    handleCallback,
  };
}
