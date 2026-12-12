import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { signAuthToken, verifyAuthToken } from '../../src/utils/jwt.js';

const SECRET = 'unit-test-jwt-secret-at-least-32-characters!';

describe('JWT helpers (unit)', () => {
  it('signs and verifies auth tokens with HS256 and expected purpose', () => {
    const token = signAuthToken(
      { sub: 'user-1', role: 'user', tokenVersion: 0, purpose: 'auth' },
      SECRET,
      '1h'
    );
    const decoded = verifyAuthToken(token, SECRET, { expectedPurpose: 'auth' });
    expect(decoded.sub).toBe('user-1');
    expect(decoded.role).toBe('user');
    expect(decoded.tokenVersion).toBe(0);
  });

  it('rejects mfa_pending tokens when an auth session token is expected', () => {
    const mfaToken = signAuthToken(
      { sub: 'user-1', role: 'user', tokenVersion: 0, purpose: 'mfa_pending' },
      SECRET,
      '5m'
    );
    expect(() =>
      verifyAuthToken(mfaToken, SECRET, { expectedPurpose: 'auth' })
    ).toThrow(/purpose|invalid/i);
  });

  it('rejects tokens signed with alg=none or wrong secret', () => {
    const forged = jwt.sign(
      { sub: 'user-1', role: 'admin', purpose: 'auth' },
      null,
      { algorithm: 'none' }
    );
    expect(() =>
      verifyAuthToken(forged, SECRET, { expectedPurpose: 'auth' })
    ).toThrow();

    const wrongSecret = signAuthToken(
      { sub: 'user-1', role: 'user', tokenVersion: 0, purpose: 'auth' },
      'other-secret-at-least-32-characters-long!!',
      '1h'
    );
    expect(() =>
      verifyAuthToken(wrongSecret, SECRET, { expectedPurpose: 'auth' })
    ).toThrow();
  });
});
