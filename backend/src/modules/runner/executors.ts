import { renderTemplate } from '../../lib/template.js';
import { listItems } from '../apps/catalog.js';
import { githubRequest } from '../github/github.client.js';

export interface ExecutionContext {
  /** Decrypted GitHub token of the Zap owner. */
  token: string;
  /** The trigger payload (e.g. GitHub pull_request event). */
  payload: GithubPullRequestEvent;
  /** The action's saved config, templates not yet rendered. */
  config: Record<string, string>;
}

export interface ExecutionResult {
  url?: string;
}

export type Executor = (ctx: ExecutionContext) => Promise<ExecutionResult>;

export interface GithubPullRequestEvent {
  action: string;
  number: number;
  pull_request: { number: number; title: string; html_url: string; user: { login: string } };
  repository: { full_name: string };
}

/** Action executors by `app:type`. Only runnable (available) actions are registered. */
export const executors: Record<string, Executor> = {
  'github:pull_request.comment': async ({ token, payload, config }) => {
    const body = renderTemplate(config['body'] ?? '', payload).trim();
    if (!body) throw new Error('Comment is empty after filling in the fields');
    const comment = await githubRequest<{ html_url: string }>(
      token,
      `/repos/${payload.repository.full_name}/issues/${payload.pull_request.number}/comments`,
      { method: 'POST', body: JSON.stringify({ body }) },
    );
    return { url: comment.html_url };
  },

  'github:pull_request.add_labels': async ({ token, payload, config }) => {
    const labels = listItems(config['labels'] ?? '');
    if (!labels.length) throw new Error('No labels to add');
    const { repository, pull_request: pr } = payload;
    await githubRequest(token, `/repos/${repository.full_name}/issues/${pr.number}/labels`, {
      method: 'POST',
      body: JSON.stringify({ labels }),
    });
    return { url: pr.html_url };
  },

  'github:pull_request.request_reviewers': async ({ token, payload, config }) => {
    const { repository, pull_request: pr } = payload;
    // GitHub rejects asking the author to review their own PR, so drop them instead of failing the run.
    const author = pr.user.login.toLowerCase();
    const reviewers = listItems(config['reviewers'] ?? '').filter((r) => r.toLowerCase() !== author);
    if (!reviewers.length) throw new Error('No reviewers left: the PR author cannot review their own pull request');
    await githubRequest(token, `/repos/${repository.full_name}/pulls/${pr.number}/requested_reviewers`, {
      method: 'POST',
      body: JSON.stringify({ reviewers }),
    });
    return { url: pr.html_url };
  },
};
