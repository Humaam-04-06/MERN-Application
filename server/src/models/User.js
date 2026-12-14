import mongoose from 'mongoose';

const SENSITIVE_FIELDS = [
  'passwordHash',
  'googleId',
  'githubId',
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

function stripSensitive(_doc, ret) {
  if (ret._id && !ret.id) {
    ret.id = String(ret._id);
  }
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

userSchema.index({ googleId: 1 }, { unique: true, sparse: true });
userSchema.index({ githubId: 1 }, { unique: true, sparse: true });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
