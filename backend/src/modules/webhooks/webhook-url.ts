import { env } from '../../config/env.js';

export const WEBHOOK_PATH = '/api/webhooks/github';

/** True when PUBLIC_URL is a smee.io channel (local development). */
export function isSmeeChannel(url: string = env.PUBLIC_URL): boolean {
  return new URL(url).hostname === 'smee.io';
}

/**
 * The URL GitHub delivers repo webhooks to. A smee channel is itself the
 * delivery URL (the dev tunnel forwards it to WEBHOOK_PATH); otherwise it's
 * the public backend URL plus the webhook path.
 */
export function webhookUrl(): string {
  return isSmeeChannel() ? env.PUBLIC_URL : new URL(WEBHOOK_PATH, env.PUBLIC_URL).toString();
}
