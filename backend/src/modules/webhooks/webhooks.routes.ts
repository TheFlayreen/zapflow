import express, { Router } from 'express';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { logger } from '../../lib/logger.js';
import type { GithubPullRequestEvent } from '../runner/executors.js';
import { handleGithubDelivery } from '../runner/runner.js';
import { isValidSignature } from './signature.js';

export const webhooksRouter = Router();

/**
 * GitHub repo webhooks. Mounted before express.json(): the signature is an
 * HMAC of the exact bytes GitHub sent, so the body must stay raw until verified.
 */
webhooksRouter.post('/github', express.raw({ type: '*/*', limit: '5mb' }), async (req, res) => {
  if (!env.GITHUB_WEBHOOK_SECRET) throw new HttpError(500, 'GITHUB_WEBHOOK_SECRET is not configured');

  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const event = req.get('x-github-event') ?? '';
  const deliveryId = req.get('x-github-delivery') ?? '';
  if (!isValidSignature(raw, req.get('x-hub-signature-256'), env.GITHUB_WEBHOOK_SECRET)) {
    logger.warn({ deliveryId, event, bytes: raw.length }, 'Rejected GitHub delivery: invalid signature');
    throw new HttpError(401, 'Invalid signature');
  }

  if (event === 'ping') {
    logger.info({ deliveryId, hookId: req.get('x-github-hook-id') }, 'GitHub webhook ping');
    res.json({ ok: true, pong: true });
    return;
  }
  if (!deliveryId) throw new HttpError(400, 'Missing X-GitHub-Delivery');

  let payload: GithubPullRequestEvent;
  try {
    payload = JSON.parse(raw.toString('utf8')) as GithubPullRequestEvent;
  } catch {
    throw new HttpError(400, 'Body is not JSON');
  }

  const outcome = await handleGithubDelivery(deliveryId, event, payload);
  logger.info({ deliveryId, event, action: payload.action, ...outcome }, 'GitHub delivery handled');
  res.json({ ok: true, ...outcome });
});
