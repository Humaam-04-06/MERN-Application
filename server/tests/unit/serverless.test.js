import fs from 'node:fs/promises';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../../src/config/logger.js';
import { createServerlessHandler } from '../../src/serverless.js';

const BASE_SERVERLESS_ENV = {
  NODE_ENV: 'production',
  PORT: '5000',
  VERCEL: '1',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster0.example.mongodb.net/stow',
  CLIENT_URL: 'https://stow.example.vercel.app',
  JWT_SECRET: 'serverless-jwt-secret-must-be-at-least-32-chars!',
  JWT_EXPIRES_IN: '30d',
  CSRF_SECRET: 'serverless-csrf-secret-must-be-at-least-32-chars',
  MFA_ENCRYPTION_KEY: 'serverless-mfa-key-must-be-at-least-32-chars!',
};

describe('Vercel Serverless & DB caching configuration (unit)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lazily boots Express once, caches cold-start calls, and serves /api/health', async () => {
    const connectDb = vi.fn().mockResolvedValue({});
    const logger = createLogger({ stream: new PassThrough(), level: 'silent' });
    const buildLogger = vi.fn(() => logger);

    const handler = createServerlessHandler({
      rawEnv: BASE_SERVERLESS_ENV,
      connectDb,
      buildLogger,
    });

    // Must not connect or crash on import/initialization before first request
    expect(connectDb).not.toHaveBeenCalled();

    const [res1, res2] = await Promise.all([
      request(handler)
        .get('/api/health')
        .set('X-Forwarded-For', '203.0.113.10'),
      request(handler)
        .get('/api/health')
        .set('X-Forwarded-For', '203.0.113.11'),
    ]);

    expect(res1.status).toBe(200);
    expect(res1.body.status).toBe('ok');
    expect(res2.status).toBe(200);
    expect(connectDb).toHaveBeenCalledWith(BASE_SERVERLESS_ENV.MONGODB_URI);
    expect(buildLogger).toHaveBeenCalledTimes(1);
  });

  it('returns safe 503 JSON without leaking secrets when database connection fails', async () => {
    const logger = createLogger({ stream: new PassThrough(), level: 'silent' });
    const handler = createServerlessHandler({
      rawEnv: BASE_SERVERLESS_ENV,
      connectDb: vi.fn().mockRejectedValue(new Error('mongodb+srv://secret-leak-uri:5432 timeout')),
      buildLogger: () => logger,
    });

    const res = await request(handler).get('/api/health');

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(JSON.stringify(res.body)).not.toContain('secret-leak-uri');
  });

  it('logs bootstrap env errors via console.error when cold-start parseEnv fails before logger init', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handler = createServerlessHandler({
      rawEnv: { NODE_ENV: 'production', VERCEL: '1' },
    });

    const res = await request(handler).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(consoleSpy).toHaveBeenCalled();
  });

  it('deduplicates concurrent connectDatabase calls and reuses open Mongoose connection', async () => {
    const { connectDatabase, disconnectDatabase } = await import('../../src/config/db.js');
    let resolveConnect;
    let fakeReadyState = 0;

    const readyStateSpy = vi
      .spyOn(mongoose.connection, 'readyState', 'get')
      .mockImplementation(() => fakeReadyState);
    const connectSpy = vi.spyOn(mongoose, 'connect').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveConnect = () => {
            fakeReadyState = 1;
            resolve(mongoose.connection);
          };
        })
    );

    const p1 = connectDatabase('mongodb+srv://user:pass@cluster0.example.mongodb.net/stow');
    const p2 = connectDatabase('mongodb+srv://user:pass@cluster0.example.mongodb.net/stow');
    expect(connectSpy).toHaveBeenCalledTimes(1);

    resolveConnect();
    await Promise.all([p1, p2]);

    await connectDatabase('mongodb+srv://user:pass@cluster0.example.mongodb.net/stow');
    expect(connectSpy).toHaveBeenCalledTimes(1);

    fakeReadyState = 0;
    await disconnectDatabase();
    readyStateSpy.mockRestore();
  });

  it('ships a valid root vercel.json and serverless API entrypoints', async () => {
    const rootDir = path.resolve(process.cwd(), '..');
    const vercelRaw = await fs.readFile(path.join(rootDir, 'vercel.json'), 'utf8');
    const vercelConfig = JSON.parse(vercelRaw);

    expect(vercelConfig.outputDirectory).toBe('client/dist');
    expect(vercelConfig.installCommand).toContain('npm --prefix server install --omit=dev');
    expect(vercelConfig.installCommand).toContain('npm --prefix client install --include=dev');
    expect(vercelConfig.buildCommand).toContain('npm --prefix client run build');
    expect(vercelConfig.functions?.['api/**/*.mjs']?.maxDuration).toBeGreaterThanOrEqual(15);

    const spaRewrite = vercelConfig.rewrites?.find((r) => r.destination === '/index.html');
    const apiRewrite = vercelConfig.rewrites?.find((r) => r.source === '/api/(.*)');
    expect(apiRewrite?.destination).toBe('/api/index.mjs');
    expect(spaRewrite).toBeDefined();
    expect(spaRewrite.source).toBe('/((?!api/|assets/).*)');
    for (const rule of [...(vercelConfig.rewrites || []), ...(vercelConfig.headers || [])]) {
      expect(rule.source).not.toContain('(?:');
    }

    const indexEntry = await fs.readFile(path.join(rootDir, 'api', 'index.mjs'), 'utf8');
    expect(indexEntry).toContain('createServerlessHandler');

    const apiPkg = JSON.parse(
      await fs.readFile(path.join(rootDir, 'api', 'package.json'), 'utf8')
    );
    expect(apiPkg.type).toBe('module');
  });
});
