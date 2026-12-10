import { SmeeClient } from 'smee-client';
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { WEBHOOK_PATH, isSmeeChannel } from './webhook-url.js';

/**
 * Local development only: when PUBLIC_URL is a smee.io channel, forward its
 * deliveries to this server so no extra terminal is needed.
 */
export async function startDevTunnel(): Promise<(() => Promise<void>) | null> {
  if (env.NODE_ENV !== 'development' || !isSmeeChannel()) return null;
  const target = `http://localhost:${env.PORT}${WEBHOOK_PATH}`;
  const client = new SmeeClient({
    source: env.PUBLIC_URL,
    target,
    logger: {
      info: (...args: unknown[]) => logger.debug({ args }, 'smee'),
      error: (...args: unknown[]) => logger.warn({ args }, 'smee error'),
    },
  });
  await client.start();
  logger.info(`Forwarding webhooks from the smee channel to ${target}`);
  return () => client.stop();
}
