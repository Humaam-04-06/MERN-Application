import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createSecurityMiddleware } from '../../src/middleware/security.js';

describe('Helmet CSP media & image origin policy (unit)', () => {
  it('allows pinned CloudFront media/poster origin while keeping script-src strict self', async () => {
    const app = express();
    const { helmetMiddleware } = createSecurityMiddleware({
      CLIENT_ORIGINS: ['http://localhost:5173'],
    });
    app.use(helmetMiddleware);
    app.get('/ping', (_req, res) => res.status(200).end());

    const res = await request(app).get('/ping');
    const csp = res.headers['content-security-policy'];

    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain('media-src \'self\' https://d2ol7oe51mr4n9.cloudfront.net');
    expect(csp).toContain('https://res.cloudinary.com https://d2ol7oe51mr4n9.cloudfront.net');
    expect(csp).toContain('https://*.googleusercontent.com');
    expect(csp).toContain('https://avatars.githubusercontent.com');
    expect(csp).not.toContain('unsafe-inline');
  });
});
