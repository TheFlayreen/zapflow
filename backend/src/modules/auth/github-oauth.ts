import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import type { GithubProfile } from '../users/user.service.js';

/**
 * `repo` lets us read the user's repos, create the PR webhook and post comments,
 * including on private repos. It is broad; a GitHub App with per-repo
 * permissions would be narrower (see README, "What I'd do next").
 */
export const GITHUB_SCOPES = ['read:user', 'repo'];

function requireOAuthConfig() {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    throw new HttpError(500, 'GitHub OAuth is not configured (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET)');
  }
  return { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET };
}

export function callbackUrl(): string {
  return new URL('/api/auth/github/callback', env.API_URL).toString();
}

export function buildAuthorizeUrl(state: string): string {
  const { clientId } = requireOAuthConfig();
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', callbackUrl());
  url.searchParams.set('scope', GITHUB_SCOPES.join(' '));
  url.searchParams.set('state', state);
  url.searchParams.set('allow_signup', 'false');
  return url.toString();
}

export async function exchangeCodeForToken(code: string): Promise<{ accessToken: string; scopes: string[] }> {
  const { clientId, clientSecret } = requireOAuthConfig();
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: callbackUrl() }),
  });
  const body = (await res.json()) as { access_token?: string; scope?: string; error?: string };
  if (!res.ok || !body.access_token) {
    throw new HttpError(401, `GitHub token exchange failed: ${body.error ?? res.status}`);
  }
  return { accessToken: body.access_token, scopes: (body.scope ?? '').split(',').filter(Boolean) };
}

export async function fetchGithubProfile(accessToken: string): Promise<GithubProfile> {
  const res = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!res.ok) throw new HttpError(401, `GitHub user lookup failed: ${res.status}`);
  return (await res.json()) as GithubProfile;
}
