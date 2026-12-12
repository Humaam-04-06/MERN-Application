import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { parseEnv } from './config/env.js';
import { createLogger } from './config/logger.js';

const envConfig = parseEnv(process.env);
const logger = createLogger({
  level: envConfig.NODE_ENV === 'production' ? 'info' : 'debug',
});

try {
  await connectDatabase(envConfig.MONGODB_URI);
  logger.info('Connected to MongoDB');
} catch (err) {
  logger.error(
    { errMessage: err?.message },
    'Failed to connect to MongoDB. Ensure Docker Desktop is running ("docker compose up -d") or check MONGODB_URI in server/.env.'
  );
  process.exit(1);
}

const app = createApp({ envConfig, logger });

const server = app.listen(envConfig.PORT, () => {
  logger.info({ port: envConfig.PORT, env: envConfig.NODE_ENV }, 'Server started');
});

server.requestTimeout = 30_000;
server.headersTimeout = 15_000;
server.keepAliveTimeout = 5_000;

async function shutdown(signal, exitCode = 0) {
  logger.info({ signal }, 'Shutting down server gracefully');
  server.close(async () => {
    await disconnectDatabase();
    process.exit(exitCode);
  });
}

process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('SIGTERM', () => shutdown('SIGTERM', 0));

process.on('unhandledRejection', (reason) => {
  logger.error(
    { errMessage: reason instanceof Error ? reason.message : String(reason) },
    'Unhandled promise rejection'
  );
  shutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (err) => {
  logger.error(
    { errName: err?.name, errMessage: err?.message },
    'Uncaught exception'
  );
  shutdown('uncaughtException', 1);
});
