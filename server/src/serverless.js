import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { parseEnv } from './config/env.js';
import { createLogger } from './config/logger.js';

/**
 * Creates a lazy, connection-cached serverless request handler for Vercel / Node HTTP.
 */
export function createServerlessHandler({
  rawEnv,
  connectDb = connectDatabase,
  buildApp = createApp,
  buildLogger = createLogger,
} = {}) {
  let cachedEnv = null;
  let cachedLogger = null;
  let cachedApp = null;

  function getRuntime() {
    if (!cachedEnv) {
      cachedEnv = parseEnv(rawEnv ?? process.env);
    }
    if (!cachedLogger) {
      cachedLogger = buildLogger({
        level: cachedEnv.NODE_ENV === 'production' ? 'info' : 'debug',
      });
    }
    if (!cachedApp) {
      cachedApp = buildApp({ envConfig: cachedEnv, logger: cachedLogger });
    }
    return { envConfig: cachedEnv, logger: cachedLogger, app: cachedApp };
  }

  return async function handler(req, res) {
    try {
      const { envConfig, app } = getRuntime();
      await connectDb(envConfig.MONGODB_URI);

      await new Promise((resolve, reject) => {
        const cleanup = () => {
          res.removeListener('finish', onDone);
          res.removeListener('close', onDone);
          res.removeListener('error', onErr);
        };
        const onDone = () => {
          cleanup();
          resolve();
        };
        const onErr = (err) => {
          cleanup();
          reject(err);
        };
        res.once('finish', onDone);
        res.once('close', onDone);
        res.once('error', onErr);
        app(req, res);
      });
    } catch (err) {
      if (cachedLogger?.error) {
        cachedLogger.error(
          { errName: err?.name, errMessage: err?.message },
          'Serverless handler failure'
        );
      } else {
        console.error('Serverless bootstrap failure:', err?.message || 'Unknown error');
      }
      if (!res.headersSent && !res.writableEnded) {
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          JSON.stringify({
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Service temporarily unavailable. Please try again shortly.',
            },
          })
        );
      }
    }
  };
}
