import { describe, expect, it } from 'vitest';
import { sanitizeValue } from '../../src/middleware/sanitize.js';

describe('sanitizeValue NoSQL & prototype pollution defense (unit)', () => {
  it('strips MongoDB $ operators, dotted keys, and prototype pollution keys recursively', () => {
    const malicious = {
      email: 'alice@example.com',
      password: { $ne: '' },
      'profile.role': 'admin',
      items: [
        { name: 'Widget', $where: 'sleep(1000)' },
        { safe: true },
      ],
    };
    Object.defineProperty(malicious, '__proto__', {
      value: { isAdmin: true },
      enumerable: true,
      configurable: true,
    });

    const clean = sanitizeValue(malicious);

    expect(clean).toEqual({
      email: 'alice@example.com',
      password: {},
      items: [{ name: 'Widget' }, { safe: true }],
    });
    expect(Object.prototype.hasOwnProperty.call(clean, 'profile.role')).toBe(false);
    expect(({}).isAdmin).toBeUndefined();
  });

  it('preserves legitimate $ and . characters inside string values', () => {
    const input = {
      email: 'alice.smith@example.com',
      priceLabel: '$29.99',
    };
    expect(sanitizeValue(input)).toEqual(input);
  });
});
