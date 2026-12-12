import jwt from 'jsonwebtoken';

/**
 * Signs an HS256 JWT with explicit token purpose ('auth' or 'mfa_pending').
 */
export function signAuthToken(payload, secret, expiresIn) {
  if (!secret || secret.length < 32) {
    throw new Error('JWT secret must be at least 32 characters');
  }
  return jwt.sign(payload, secret, {
    algorithm: 'HS256',
    expiresIn,
  });
}

/**
 * Verifies an HS256 JWT and asserts it matches the expected token purpose.
 */
export function verifyAuthToken(token, secret, { expectedPurpose = 'auth' } = {}) {
  if (!token || typeof token !== 'string') {
    throw new Error('Authentication token is required');
  }
  const decoded = jwt.verify(token, secret, {
    algorithms: ['HS256'],
  });
  if (!decoded || decoded.purpose !== expectedPurpose) {
    throw new Error('Invalid token purpose');
  }
  return decoded;
}
