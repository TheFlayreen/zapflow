import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { githubRequest } from '../github/github.client.js';
import { webhookUrl } from './webhook-url.js';

interface GithubHook {
  id: number;
  config: { url?: string };
}

/**
 * One webhook per repository, shared by every Zap on it. We don't store hook
 * ids: the hook is found by its delivery URL, which keeps this idempotent and
 * self-healing (a hook deleted on GitHub is simply recreated on the next enable).
 */
async function findHook(token: string, repo: string): Promise<GithubHook | undefined> {
  const hooks = await githubRequest<GithubHook[]>(token, `/repos/${repo}/hooks?per_page=100`);
  return hooks.find((h) => h.config.url === webhookUrl());
}

export async function ensureRepoHook(token: string, repo: string): Promise<void> {
  if (!env.GITHUB_WEBHOOK_SECRET) throw new HttpError(500, 'Webhooks are not configured (GITHUB_WEBHOOK_SECRET)');
  try {
    if (await findHook(token, repo)) return;
    await githubRequest(token, `/repos/${repo}/hooks`, {
      method: 'POST',
      body: JSON.stringify({
        name: 'web',
        active: true,
        events: ['pull_request'],
        config: { url: webhookUrl(), content_type: 'json', secret: env.GITHUB_WEBHOOK_SECRET, insecure_ssl: '0' },
      }),
    });
  } catch (err) {
    if (err instanceof HttpError && err.status !== 401) {
      // 404 here usually means "no admin rights on this repo" (GitHub hides it).
      throw new HttpError(400, `Couldn't add a webhook to ${repo}: ${err.message}. You need admin access to the repository.`);
    }
    throw err;
  }
}

export async function removeRepoHook(token: string, repo: string): Promise<void> {
  const hook = await findHook(token, repo);
  if (hook) await githubRequest(token, `/repos/${repo}/hooks/${hook.id}`, { method: 'DELETE' });
}
