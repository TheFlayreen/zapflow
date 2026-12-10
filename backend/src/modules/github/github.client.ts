import { HttpError } from '../../lib/http-error.js';

const API = 'https://api.github.com';

/**
 * Minimal GitHub REST helper. Maps auth failures to a 401 the frontend can act on
 * (send the user to sign in again) and keeps GitHub's message for other errors.
 */
export async function githubRequest<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (res.status === 401) throw new HttpError(401, 'GitHub access expired, please sign in again');
  if (!res.ok) throw new HttpError(res.status === 404 ? 404 : 502, `GitHub: ${body.message ?? res.statusText}`);
  return body;
}

export interface RepoSummary {
  fullName: string;
  private: boolean;
  htmlUrl: string;
}

interface GithubRepo {
  full_name: string;
  private: boolean;
  html_url: string;
  archived: boolean;
  permissions?: { admin?: boolean };
}

/** Repos the user can add a webhook to (admin permission), most recently updated first. */
export async function listAdminRepos(token: string): Promise<RepoSummary[]> {
  const repos = await githubRequest<GithubRepo[]>(
    token,
    '/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member',
  );
  return repos
    .filter((r) => r.permissions?.admin && !r.archived)
    .map((r) => ({ fullName: r.full_name, private: r.private, htmlUrl: r.html_url }));
}

export interface Collaborator {
  login: string;
  avatarUrl: string;
}

/** People with access to the repo: the candidates for "Request reviewers". */
export async function listCollaborators(token: string, repo: string): Promise<Collaborator[]> {
  const people = await githubRequest<{ login: string; avatar_url: string; type: string }[]>(
    token,
    `/repos/${repo}/collaborators?per_page=100`,
  );
  return people.filter((p) => p.type !== 'Bot').map((p) => ({ login: p.login, avatarUrl: p.avatar_url }));
}
