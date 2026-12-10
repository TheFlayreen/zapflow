import { isValidObjectId } from 'mongoose';
import { HttpError } from '../../lib/http-error.js';
import { logger } from '../../lib/logger.js';
import { ZapRunModel } from '../runs/run.model.js';
import { getGithubToken } from '../users/user.service.js';
import { ensureRepoHook, removeRepoHook } from '../webhooks/repo-hooks.js';
import { type Zap, ZapModel } from './zap.model.js';
import { ZapInput } from './zap.schema.js';

type ZapLike = Pick<ZapInput, 'enabled' | 'trigger'>;

/** The repo whose webhook this Zap needs, if any. */
function watchedRepo(zap: ZapLike | null): string | null {
  return zap?.enabled && zap.trigger.app === 'github' ? (zap.trigger.config['repo'] ?? null) : null;
}

/**
 * Called BEFORE saving: turning a GitHub Zap on must not succeed unless the repo
 * webhook exists, otherwise the Zap would look on but never fire.
 */
async function ensureHookFor(userId: string, next: ZapLike | null) {
  const repo = watchedRepo(next);
  if (repo) await ensureRepoHook(await getGithubToken(userId), repo);
}

/**
 * Called AFTER saving: drop the repo webhook once no enabled Zap uses it.
 * Best effort: a leftover hook is harmless (deliveries simply match no Zap).
 */
async function releaseHookFor(userId: string, previous: ZapLike | null, next: ZapLike | null) {
  const repo = watchedRepo(previous);
  if (!repo || repo === watchedRepo(next)) return;
  const stillUsed = await ZapModel.exists({ enabled: true, 'trigger.app': 'github', 'trigger.config.repo': repo });
  if (stillUsed) return;
  try {
    await removeRepoHook(await getGithubToken(userId), repo);
  } catch (err) {
    logger.warn({ err, repo }, 'Could not remove repo webhook');
  }
}

/**
 * Every query is scoped by the owner's userId, which comes from the session,
 * never from the request body. Someone else's Zap is a 404, not a 403, so ids
 * of other users' Zaps aren't confirmed to exist.
 */

export async function listZaps(userId: string): Promise<Zap[]> {
  return ZapModel.find({ userId }).sort({ updatedAt: -1 }).lean<Zap[]>();
}

export async function getZap(userId: string, id: string): Promise<Zap> {
  if (!isValidObjectId(id)) throw new HttpError(404, 'Zap not found');
  const zap = await ZapModel.findOne({ _id: id, userId }).lean<Zap>();
  if (!zap) throw new HttpError(404, 'Zap not found');
  return zap;
}

export async function createZap(userId: string, input: ZapInput): Promise<Zap> {
  await ensureHookFor(userId, input);
  const zap = await ZapModel.create({ ...input, userId });
  return zap.toObject() as Zap;
}

export async function updateZap(userId: string, id: string, input: ZapInput): Promise<Zap> {
  const previous = await getZap(userId, id);
  await ensureHookFor(userId, input);
  const zap = await ZapModel.findOneAndReplace({ _id: id, userId }, { ...input, userId }, { returnDocument: 'after' }).lean<Zap>();
  if (!zap) throw new HttpError(404, 'Zap not found');
  await releaseHookFor(userId, previous, zap);
  return zap;
}

/** On/off toggle. Re-validates the whole Zap, so e.g. a "coming soon" app can't be switched on. */
export async function setZapEnabled(userId: string, id: string, enabled: boolean): Promise<Zap> {
  const current = await getZap(userId, id);
  const input = ZapInput.parse({
    name: current.name,
    enabled,
    trigger: current.trigger,
    action: current.action,
  });
  return updateZap(userId, id, input);
}

export async function deleteZap(userId: string, id: string): Promise<void> {
  const previous = await getZap(userId, id);
  await ZapModel.deleteOne({ _id: id, userId });
  await ZapRunModel.deleteMany({ zapId: previous._id });
  await releaseHookFor(userId, previous, null);
}
