import { renderTemplate } from '../../lib/template.js';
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
};
