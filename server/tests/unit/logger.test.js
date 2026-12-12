import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/config/logger.js';

describe('createLogger sensitive data redaction (unit)', () => {
  it('redacts passwords, tokens, cookies, OTPs, and SMTP secrets from logs', () => {
    const chunks = [];
    const stream = new PassThrough();
    stream.on('data', (chunk) => chunks.push(chunk.toString('utf8')));

    const logger = createLogger({ stream, level: 'info' });
    logger.info(
      {
        email: 'user@example.com',
        password: 'SuperSecretPassword123!',
        passwordHash: '$2a$12$hashvalue',
        token: 'jwt.token.value',
        otp: '482910',
        smtpPass: 'smtp-secret-pass',
        req: {
          headers: {
            authorization: 'Bearer secret-bearer',
            cookie: 'access_token=abc123',
          },
        },
      },
      'auth attempt'
    );

    const output = chunks.join('');
    expect(output).toContain('user@example.com');
    expect(output).not.toContain('SuperSecretPassword123!');
    expect(output).not.toContain('$2a$12$hashvalue');
    expect(output).not.toContain('jwt.token.value');
    expect(output).not.toContain('482910');
    expect(output).not.toContain('smtp-secret-pass');
    expect(output).not.toContain('secret-bearer');
    expect(output).not.toContain('access_token=abc123');
    expect(output).toContain('[REDACTED]');
  });
});
