import pino from 'pino';

const REDACT_PATHS = [
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'token',
  'accessToken',
  'refreshToken',
  'csrfToken',
  'resetToken',
  'verificationToken',
  'otp',
  'mfaSecret',
  'smtpPass',
  'SMTP_PASS',
  'JWT_SECRET',
  'CSRF_SECRET',
  'secret',
  'authorization',
  'cookie',
  '*.password',
  '*.passwordHash',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.otp',
  '*.secret',
  '*.smtpPass',
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
];

/**
 * Creates a Pino logger with strict redaction of credentials, tokens, cookies, and OTPs.
 */
export function createLogger({ stream, level = 'info' } = {}) {
  const options = {
    level,
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
  };

  return stream ? pino(options, stream) : pino(options);
}
