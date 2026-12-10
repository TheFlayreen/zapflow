import { vi } from 'vitest';

export interface FakeGithub {
  /** Repos returned by GET /user/repos (all with admin rights). */
  repos: string[];
  hooks: Map<string, { id: number; url: string; secret: string; events: string[] }[]>;
  comments: { repo: string; number: number; body: string; token: string }[];
  /** Repos where the token has no admin rights (hook API returns 404). */
  noAdmin: Set<string>;
  /** Make comment creation fail with this status. */
  failComments?: number;
  labels: { repo: string; number: number; labels: string[] }[];
  reviewRequests: { repo: string; number: number; reviewers: string[] }[];
  /** Logins that aren't collaborators: requesting them fails with 422 like GitHub. */
  notCollaborators: Set<string>;
  /** GET /repos/{repo}/collaborators. */
  collaborators: Map<string, { login: string; type?: string }[]>;
}

/**
 * Stubs global fetch with a tiny in-memory GitHub: repo hooks and PR comments.
 * Anything else fails loudly so tests never hit the network.
 */
export function fakeGithub(): FakeGithub {
  const gh: FakeGithub = {
    repos: [],
    hooks: new Map(),
    comments: [],
    noAdmin: new Set(),
    labels: [],
    reviewRequests: [],
    notCollaborators: new Set(),
    collaborators: new Map(),
  };
  let nextId = 1;

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL, init: RequestInit = {}) => {
      const url = new URL(String(input));
      const method = init.method ?? 'GET';
      const token = String((init.headers as Record<string, string>)?.['Authorization'] ?? '').replace('Bearer ', '');
      const body = init.body ? JSON.parse(String(init.body)) : undefined;

      if (url.pathname === '/user/repos' && method === 'GET') {
        return Response.json(
          gh.repos.map((r) => ({ full_name: r, private: false, html_url: `https://github.com/${r}`, archived: false, permissions: { admin: true } })),
        );
      }

      const hooksMatch = url.pathname.match(/^\/repos\/([^/]+\/[^/]+)\/hooks(?:\/(\d+))?$/);
      if (hooksMatch) {
        const repo = hooksMatch[1]!;
        if (gh.noAdmin.has(repo)) return Response.json({ message: 'Not Found' }, { status: 404 });
        const list = gh.hooks.get(repo) ?? [];
        if (method === 'GET') return Response.json(list.map((h) => ({ id: h.id, config: { url: h.url } })));
        if (method === 'POST') {
          list.push({ id: nextId++, url: body.config.url, secret: body.config.secret, events: body.events });
          gh.hooks.set(repo, list);
          return Response.json({ id: nextId - 1 }, { status: 201 });
        }
        if (method === 'DELETE') {
          gh.hooks.set(repo, list.filter((h) => h.id !== Number(hooksMatch[2])));
          return new Response(null, { status: 204 });
        }
      }

      const commentMatch = url.pathname.match(/^\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)\/comments$/);
      if (commentMatch && method === 'POST') {
        if (gh.failComments) return Response.json({ message: 'Resource not accessible' }, { status: gh.failComments });
        const comment = { repo: commentMatch[1]!, number: Number(commentMatch[2]), body: body.body, token };
        gh.comments.push(comment);
        return Response.json(
          { html_url: `https://github.com/${comment.repo}/pull/${comment.number}#issuecomment-${gh.comments.length}` },
          { status: 201 },
        );
      }

      const collabMatch = url.pathname.match(/^\/repos\/([^/]+\/[^/]+)\/collaborators$/);
      if (collabMatch && method === 'GET') {
        const people = gh.collaborators.get(collabMatch[1]!);
        if (!people) return Response.json({ message: 'Not Found' }, { status: 404 });
        return Response.json(
          people.map((p) => ({ login: p.login, type: p.type ?? 'User', avatar_url: `https://avatars.example/${p.login}` })),
        );
      }

      const labelsMatch = url.pathname.match(/^\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)\/labels$/);
      if (labelsMatch && method === 'POST') {
        gh.labels.push({ repo: labelsMatch[1]!, number: Number(labelsMatch[2]), labels: body.labels });
        return Response.json(body.labels.map((name: string) => ({ name })));
      }

      const reviewersMatch = url.pathname.match(/^\/repos\/([^/]+\/[^/]+)\/pulls\/(\d+)\/requested_reviewers$/);
      if (reviewersMatch && method === 'POST') {
        if ((body.reviewers as string[]).some((r) => gh.notCollaborators.has(r))) {
          return Response.json({ message: 'Reviews may only be requested from collaborators.' }, { status: 422 });
        }
        gh.reviewRequests.push({ repo: reviewersMatch[1]!, number: Number(reviewersMatch[2]), reviewers: body.reviewers });
        return Response.json({ html_url: `https://github.com/${reviewersMatch[1]}/pull/${reviewersMatch[2]}` }, { status: 201 });
      }

      return Response.json({ message: `Unexpected ${method} ${url.pathname}` }, { status: 500 });
    }),
  );
  return gh;
}
