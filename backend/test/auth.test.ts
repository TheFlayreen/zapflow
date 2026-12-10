import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/modules/users/user.service.js', () => ({
  upsertGithubUser: vi.fn(async () => ({ _id: 'user-1', login: 'octocat' })),
  findUserById: vi.fn(async (id: string) =>
    id === 'user-1' ? { _id: 'user-1', login: 'octocat', name: 'Octo Cat', avatarUrl: 'https://a/1.png' } : null,
  ),
}));

const { createApp } = await import('../src/app.js');
const users = await import('../src/modules/users/user.service.js');

const app = createApp();
const sessionFor = (userId: string) => `zf_session=${jwt.sign({}, 'test-secret-at-least-8', { subject: userId })}`;

function cookieValue(res: request.Response, name: string): string | undefined {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const line = raw?.find((c) => c.startsWith(`${name}=`));
  return line?.split(';')[0]?.slice(name.length + 1);
}

describe('GET /api/auth/github', () => {
  it('redirects to GitHub with client id, scopes and a state bound to a cookie', async () => {
    const res = await request(app).get('/api/auth/github');
    expect(res.status).toBe(302);
    const url = new URL(res.headers.location!);
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('test-client-id');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3000/api/auth/github/callback');
    expect(url.searchParams.get('scope')).toBe('read:user repo');
    const state = url.searchParams.get('state');
    expect(state).toBeTruthy();
    expect(cookieValue(res, 'zf_oauth_state')).toBe(state);
  });
});

describe('GET /api/auth/github/callback', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes('/login/oauth/access_token')) {
          return Response.json({ access_token: 'gho_test', scope: 'read:user,repo' });
        }
        if (url === 'https://api.github.com/user') {
          return Response.json({ id: 1, login: 'octocat', name: 'Octo Cat', avatar_url: 'https://a/1.png' });
        }
        return new Response('unexpected', { status: 500 });
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('rejects a state that does not match the cookie (CSRF)', async () => {
    const res = await request(app)
      .get('/api/auth/github/callback?code=abc&state=attacker')
      .set('Cookie', 'zf_oauth_state=expected');
    expect(res.status).toBe(400);
    expect(users.upsertGithubUser).not.toHaveBeenCalled();
  });

  it('rejects a callback without the state cookie', async () => {
    const res = await request(app).get('/api/auth/github/callback?code=abc&state=s1');
    expect(res.status).toBe(400);
  });

  it('sends the user back to login when they deny access', async () => {
    const res = await request(app)
      .get('/api/auth/github/callback?error=access_denied&state=s1')
      .set('Cookie', 'zf_oauth_state=s1');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://localhost:4200/login?error=denied');
  });

  it('exchanges the code, stores the user and sets an httpOnly session cookie', async () => {
    const res = await request(app)
      .get('/api/auth/github/callback?code=abc&state=s1')
      .set('Cookie', 'zf_oauth_state=s1');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://localhost:4200');
    expect(users.upsertGithubUser).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1, login: 'octocat' }),
      'gho_test',
      ['read:user', 'repo'],
    );
    const setCookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('zf_session='));
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
  });

  it('redirects to login with an error when GitHub rejects the code', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'bad_verification_code' })));
    const res = await request(app)
      .get('/api/auth/github/callback?code=expired&state=s1')
      .set('Cookie', 'zf_oauth_state=s1');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://localhost:4200/login?error=failed');
  });

  it.each([
    ['a 500 HTML error page', async () => new Response('<!DOCTYPE html><title>Server Error</title>', { status: 500 })],
    ['a 200 that is not JSON', async () => new Response('<!DOCTYPE html>', { status: 200 })],
    ['a network error', async () => { throw new TypeError('fetch failed'); }],
  ])('tells the user GitHub is down on %s', async (_name, impl) => {
    vi.stubGlobal('fetch', vi.fn(impl));
    const res = await request(app)
      .get('/api/auth/github/callback?code=abc&state=s1')
      .set('Cookie', 'zf_oauth_state=s1');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://localhost:4200/login?error=github_down');
  });
});

describe('GET /api/auth/me', () => {
  it('returns 401 without a session', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('returns 401 for a forged session', async () => {
    const forged = jwt.sign({}, 'wrong-secret', { subject: 'user-1' });
    const res = await request(app).get('/api/auth/me').set('Cookie', `zf_session=${forged}`);
    expect(res.status).toBe(401);
  });

  it('returns the public profile without the token', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', sessionFor('user-1'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'user-1', login: 'octocat', name: 'Octo Cat', avatarUrl: 'https://a/1.png' });
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the session cookie', async () => {
    const res = await request(app).post('/api/auth/logout').set('Cookie', sessionFor('user-1'));
    expect(res.status).toBe(204);
    expect(cookieValue(res, 'zf_session')).toBe('');
  });
});
