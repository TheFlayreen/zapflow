import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { useTestDb } from './helpers/db.js';
import { type FakeGithub, fakeGithub } from './helpers/github.js';
import { createTestUser, newUserId, sessionCookie } from './helpers/session.js';

useTestDb();
const app = createApp();
let gh: FakeGithub;
beforeEach(() => {
  gh = fakeGithub();
});
afterEach(() => vi.unstubAllGlobals());

const validZap = () => ({
  name: 'Thank PR authors',
  enabled: true,
  trigger: { app: 'github', event: 'pull_request.opened', config: { repo: 'octo/repo' } },
  action: { app: 'github', type: 'pull_request.comment', config: { body: 'Thanks @{{pull_request.user.login}}!' } },
});

const as = (userId: string) => ({
  get: (url: string) => request(app).get(url).set('Cookie', sessionCookie(userId)),
  post: (url: string, body: object) => request(app).post(url).set('Cookie', sessionCookie(userId)).send(body),
  put: (url: string, body: object) => request(app).put(url).set('Cookie', sessionCookie(userId)).send(body),
  patch: (url: string, body: object) => request(app).patch(url).set('Cookie', sessionCookie(userId)).send(body),
  delete: (url: string) => request(app).delete(url).set('Cookie', sessionCookie(userId)),
});

const issuePaths = (res: request.Response) => (res.body.issues as { path: string }[]).map((i) => i.path);

describe('Zaps API', () => {
  it('requires a session', async () => {
    expect((await request(app).get('/api/zaps')).status).toBe(401);
    expect((await request(app).post('/api/zaps').send(validZap())).status).toBe(401);
  });

  it('creates, reads, updates, toggles and deletes a Zap', async () => {
    const me = as(await createTestUser());
    const created = await me.post('/api/zaps', validZap());
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Thank PR authors', enabled: true });
    const id = created.body.id as string;

    expect((await me.get(`/api/zaps/${id}`)).body.trigger.config.repo).toBe('octo/repo');

    const updated = await me.put(`/api/zaps/${id}`, { ...validZap(), name: 'Renamed' });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe('Renamed');

    const off = await me.patch(`/api/zaps/${id}`, { enabled: false });
    expect(off.body.enabled).toBe(false);

    expect((await me.delete(`/api/zaps/${id}`)).status).toBe(204);
    expect((await me.get(`/api/zaps/${id}`)).status).toBe(404);
  });

  it('keeps Zaps private to their owner', async () => {
    const alice = as(await createTestUser());
    const bob = as(await createTestUser());
    const { body: zap } = await alice.post('/api/zaps', validZap());

    expect((await bob.get('/api/zaps')).body).toEqual([]);
    expect((await bob.get(`/api/zaps/${zap.id}`)).status).toBe(404);
    expect((await bob.put(`/api/zaps/${zap.id}`, validZap())).status).toBe(404);
    expect((await bob.patch(`/api/zaps/${zap.id}`, { enabled: false })).status).toBe(404);
    expect((await bob.delete(`/api/zaps/${zap.id}`)).status).toBe(404);
    expect((await alice.get('/api/zaps')).body).toHaveLength(1);
  });

  it('ignores a userId sent in the body', async () => {
    const alice = newUserId();
    const mallory = as(await createTestUser());
    await mallory.post('/api/zaps', { ...validZap(), userId: alice });
    expect((await as(alice).get('/api/zaps')).body).toEqual([]);
  });

  it('returns 404 for a malformed id', async () => {
    expect((await as(newUserId()).get('/api/zaps/not-an-id')).status).toBe(404);
  });
});

describe('Zap validation', () => {
  const me = () => as(newUserId()); // validation fails before any GitHub call

  it('rejects unknown apps, triggers and actions', async () => {
    const res = await me().post('/api/zaps', {
      ...validZap(),
      trigger: { app: 'myspace', event: 'x', config: {} },
      action: { app: 'github', type: 'delete_repo', config: {} },
    });
    expect(res.status).toBe(400);
    expect(issuePaths(res)).toEqual(expect.arrayContaining(['trigger.app', 'action.type']));
  });

  it('requires the repo in owner/name form', async () => {
    const zap = validZap();
    zap.trigger.config.repo = 'just-a-name';
    const res = await me().post('/api/zaps', zap);
    expect(res.status).toBe(400);
    expect(issuePaths(res)).toContain('trigger.config.repo');
  });

  it('requires a comment body', async () => {
    const zap = validZap();
    zap.action.config.body = '   ';
    const res = await me().post('/api/zaps', zap);
    expect(issuePaths(res)).toContain('action.config.body');
  });

  it('rejects placeholders the trigger does not provide', async () => {
    const zap = validZap();
    zap.action.config.body = 'Hi {{pull_request.user.login}}, token: {{secrets.token}}';
    const res = await me().post('/api/zaps', zap);
    expect(res.status).toBe(400);
    expect(res.body.issues[0].message).toContain('{{secrets.token}}');
  });

  it('allows saving a "coming soon" app as a draft but not turning it on', async () => {
    const draft = {
      name: 'Later',
      enabled: false,
      trigger: { app: 'gitlab', event: 'merge_request_opened', config: {} },
      action: { app: 'slack', type: 'send_channel_message', config: {} },
    };
    const user = me();
    const created = await user.post('/api/zaps', draft);
    expect(created.status).toBe(201);
    const on = await user.patch(`/api/zaps/${created.body.id}`, { enabled: true });
    expect(on.status).toBe(400);
    expect(issuePaths(on)).toContain('enabled');
  });

  it('rejects an action that needs a pull request when the trigger has none', async () => {
    const res = await me().post('/api/zaps', {
      ...validZap(),
      enabled: false,
      trigger: { app: 'jira', event: 'issue_created', config: {} },
    });
    expect(res.status).toBe(400);
    expect(issuePaths(res)).toContain('action.type');
  });

  it('drops config keys the catalog does not define', async () => {
    const zap = validZap();
    (zap.action.config as Record<string, string>).evil = 'x';
    const res = await as(await createTestUser()).post('/api/zaps', zap);
    expect(res.body.action.config).toEqual({ body: 'Thanks @{{pull_request.user.login}}!' });
  });
});

describe('Repo webhook lifecycle', () => {
  const HOOK_URL = 'https://zapflow.test/api/webhooks/github';

  it('adds one pull_request webhook with our secret when a GitHub Zap is turned on', async () => {
    const me = as(await createTestUser());
    await me.post('/api/zaps', validZap());
    await me.post('/api/zaps', { ...validZap(), name: 'Second Zap, same repo' });
    expect(gh.hooks.get('octo/repo')).toEqual([
      { id: 1, url: HOOK_URL, secret: 'test-webhook-secret', events: ['pull_request'] },
    ]);
  });

  it('does not add a webhook for a Zap saved as off', async () => {
    await as(await createTestUser()).post('/api/zaps', { ...validZap(), enabled: false });
    expect(gh.hooks.size).toBe(0);
  });

  it('refuses to turn a Zap on when the user cannot add the webhook, and saves nothing', async () => {
    gh.noAdmin.add('octo/repo');
    const me = as(await createTestUser());
    const res = await me.post('/api/zaps', validZap());
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('admin access');
    expect((await me.get('/api/zaps')).body).toEqual([]);
  });

  it('removes the webhook only when the last enabled Zap on the repo goes away', async () => {
    const me = as(await createTestUser());
    const a = (await me.post('/api/zaps', validZap())).body;
    const b = (await me.post('/api/zaps', validZap())).body;

    await me.patch(`/api/zaps/${a.id}`, { enabled: false });
    expect(gh.hooks.get('octo/repo')).toHaveLength(1);

    await me.delete(`/api/zaps/${b.id}`);
    expect(gh.hooks.get('octo/repo')).toEqual([]);
  });

  it('moves the webhook when the Zap switches repository', async () => {
    const me = as(await createTestUser());
    const zap = (await me.post('/api/zaps', validZap())).body;
    const moved = validZap();
    moved.trigger.config.repo = 'octo/other';
    await me.put(`/api/zaps/${zap.id}`, moved);
    expect(gh.hooks.get('octo/repo')).toEqual([]);
    expect(gh.hooks.get('octo/other')).toHaveLength(1);
  });
});

describe('GET /api/apps', () => {
  it('lists several developer tools with only GitHub available', async () => {
    const res = await request(app).get('/api/apps');
    expect(res.body.length).toBeGreaterThanOrEqual(5);
    expect(res.body.filter((a: { available: boolean }) => a.available).map((a: { id: string }) => a.id)).toEqual(['github']);
  });
});
