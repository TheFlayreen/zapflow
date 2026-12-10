import { logger } from '../../lib/logger.js';
import { ZapRunModel } from '../runs/run.model.js';
import { getGithubToken } from '../users/user.service.js';
import { type Zap, ZapModel } from '../zaps/zap.model.js';
import { type GithubPullRequestEvent, executors } from './executors.js';

export interface DeliveryOutcome {
  matched: number;
  ran: number;
  skippedDuplicates: number;
}

/** Maps a GitHub webhook (X-GitHub-Event + payload.action) to our trigger id. */
export function triggerIdFor(event: string, payload: { action?: string }): string | null {
  if (event === 'pull_request' && payload.action === 'opened') return 'pull_request.opened';
  return null;
}

/**
 * Runs every enabled Zap whose trigger matches this delivery. Each Zap gets a
 * ZapRun row inserted *before* the action runs; the unique (zapId, deliveryId)
 * index turns a GitHub redelivery into a no-op instead of a second comment.
 */
export async function handleGithubDelivery(
  deliveryId: string,
  event: string,
  payload: GithubPullRequestEvent,
): Promise<DeliveryOutcome> {
  const triggerId = triggerIdFor(event, payload);
  if (!triggerId) return { matched: 0, ran: 0, skippedDuplicates: 0 };

  const repo = payload.repository.full_name;
  const zaps = await ZapModel.find({
    enabled: true,
    'trigger.app': 'github',
    'trigger.event': triggerId,
    'trigger.config.repo': repo,
  }).lean<Zap[]>();

  const results = await Promise.all(zaps.map((zap) => runZap(zap, deliveryId, event, payload)));
  return {
    matched: zaps.length,
    ran: results.filter((r) => r === 'ran').length,
    skippedDuplicates: results.filter((r) => r === 'duplicate').length,
  };
}

async function runZap(zap: Zap, deliveryId: string, event: string, payload: GithubPullRequestEvent) {
  const pr = payload.pull_request;
  let runId;
  try {
    const run = await ZapRunModel.create({
      zapId: zap._id,
      userId: zap.userId,
      deliveryId,
      event,
      status: 'running',
      trigger: { repo: payload.repository.full_name, number: pr.number, title: pr.title, url: pr.html_url },
    });
    runId = run._id;
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return 'duplicate' as const;
    throw err;
  }

  const log = logger.child({ zapId: String(zap._id), deliveryId });
  try {
    const executor = executors[`${zap.action.app}:${zap.action.type}`];
    if (!executor) throw new Error(`Action ${zap.action.app}:${zap.action.type} can't run yet`);
    const token = await getGithubToken(String(zap.userId));
    const result = await executor({ token, payload, config: zap.action.config ?? {} });
    await ZapRunModel.updateOne({ _id: runId }, { status: 'success', result });
    log.info({ resultUrl: result.url }, 'Zap ran');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await ZapRunModel.updateOne({ _id: runId }, { status: 'error', error: message });
    log.warn({ error: message }, 'Zap failed');
  }
  return 'ran' as const;
}
