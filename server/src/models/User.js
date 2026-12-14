import mongoose from 'mongoose';
import { isOAuthAvatarChoicePending } from '../modules/users/avatar.state.js';

export { isOAuthAvatarChoicePending };

const SENSITIVE_FIELDS = [
  'passwordHash',
  'googleId',
  'githubId',
  'avatarPublicId',
  'emailVerificationTokenHash',
  'emailVerificationExpires',
  'passwordResetTokenHash',
  'passwordResetExpires',
  'mfaOtpHash',
  'mfaOtpExpires',
  'mfaOtpAttempts',
  'mfaTotpSecret',
  'mfaLastTotpStep',
  '__v',
];

function isPrivateOrLocalHostname(hostname = '') {
  const host = String(hostname).toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^\[?(fe80|fc00|fd[0-9a-f]{2}|::ffff:(127\.|10\.|192\.168\.|169\.254\.))/i.test(host)
  ) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4Match) return false;
  const [, a, b] = ipv4Match.map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

export function isSafePublicHttpsUrl(value, maxLen = 500) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    return !isPrivateOrLocalHostname(parsed.hostname);
  } catch {
    return false;
  }
}

function isValidAvatarUrl(value) {
  if (value === '' || value === undefined) return true;
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length > 750_000) return false;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  return isSafePublicHttpsUrl(trimmed, 1000);
}

function isValidHttpsUrl(value) {
  if (value === '' || value === undefined) return true;
  return isSafePublicHttpsUrl(value, 500);
}

function stripSensitive(_doc, ret) {
  if (ret._id && !ret.id) {
    ret.id = String(ret._id);
  }
  ret.avatarUrl = ret.avatarUrl || '';
  ret.oauthAvatarUrl = ret.oauthAvatarUrl || '';
  ret.avatarSource = ret.avatarSource || 'none';
  ret.needsAvatarChoice = isOAuthAvatarChoicePending(ret);
  for (const field of SENSITIVE_FIELDS) {
    delete ret[field];
  }
  return ret;
}

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [30, 'Phone cannot exceed 30 characters'],
      default: '',
    },
    passwordHash: {
      type: String,
      required: [
        function () {
          return this.authProvider === 'local';
        },
        'Password hash is required for local accounts',
      ],
      select: false,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google', 'github'],
      default: 'local',
    },
    googleId: {
      type: String,
      trim: true,
      select: false,
    },
    githubId: {
      type: String,
      trim: true,
      select: false,
    },
    avatarUrl: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: isValidAvatarUrl,
        message: 'Avatar must be empty, a valid HTTPS URL, or a PNG/JPEG/WebP image',
      },
    },
    avatarPublicId: {
      type: String,
      trim: true,
      default: '',
      select: false,
    },
    oauthAvatarUrl: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: isValidHttpsUrl,
        message: 'OAuth avatar URL must be a valid HTTPS URL',
      },
    },
    avatarSource: {
      type: String,
      enum: ['none', 'google', 'github', 'upload', 'dismissed'],
      default: 'none',
    },
    role: {
      type: String,
      enum: {
        values: ['user', 'admin'],
        message: 'Role must be user or admin',
      },
      default: 'user',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    mfaEnabled: { type: Boolean, default: false },
    mfaMethod: {
      type: String,
      enum: ['none', 'email', 'totp'],
      default: 'none',
    },
    mfaOtpHash: { type: String, select: false },
    mfaOtpExpires: { type: Date, select: false },
    mfaOtpAttempts: { type: Number, default: 0, select: false },
    mfaTotpSecret: { type: String, select: false },
    mfaLastTotpStep: { type: Number, default: -1, select: false },
    tokenVersion: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: { transform: stripSensitive },
    toObject: { transform: stripSensitive },
  }
);

userSchema.pre('validate', function () {
  if (this.mfaEnabled && this.mfaMethod === 'none') {
    this.invalidate('mfaMethod', 'mfaMethod cannot be none when mfaEnabled is true');
  }
  if (!this.mfaEnabled && this.mfaMethod !== 'none') {
    this.invalidate('mfaEnabled', 'mfaEnabled must be true when mfaMethod is active');
  }
});

userSchema.index({ googleId: 1 }, { unique: true, sparse: true });
userSchema.index({ githubId: 1 }, { unique: true, sparse: true });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
