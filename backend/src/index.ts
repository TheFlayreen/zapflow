import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectMongo, disconnectMongo } from './db/mongo.js';
import { logger } from './lib/logger.js';
import { startDevTunnel } from './modules/webhooks/dev-tunnel.js';
import { webhookUrl } from './modules/webhooks/webhook-url.js';

async function main() {
  await connectMongo();
  const server = createApp().listen(env.PORT, () => {
    logger.info(`API listening on http://localhost:${env.PORT}`);
    logger.info(`Repo webhooks will deliver to ${webhookUrl()}`);
  });
  const stopTunnel = await startDevTunnel().catch((err: unknown) => {
    logger.warn({ err }, 'Could not start the smee tunnel; webhooks will not reach this machine');
    return null;
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(() => {
      void Promise.resolve(stopTunnel?.())
        .then(() => disconnectMongo())
        .finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error({ err }, 'Failed to start');
  process.exit(1);
});
