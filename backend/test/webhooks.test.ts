import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { sign } from '../src/modules/webhooks/signature.js';
import { useTestDb } from './helpers/db.js';
import { type FakeGithub, fakeGithub } from './helpers/github.js';
import { createTestUser, sessionCookie } from './helpers/session.js';

useTestDb();
const app = createApp();
const SECRET = 'test-webhook-secret';
let gh: FakeGithub;
beforeEach(() => {
  gh = fakeGithub();
});
afterEach(() => vi.unstubAllGlobals());

const prOpened = (repo = 'octo/repo', overrides: Record<string, unknown> = {}) => ({
  action: 'opened',
  number: 7,
  pull_request: { number: 7, title: 'Fix typo', html_url: `https://github.com/${repo}/pull/7`, user: { login: 'petro' } },
  repository: { full_name: repo },
  ...overrides,
});

function deliver(
  payload: object,
  { event = 'pull_request', delivery = crypto.randomUUID() as string, secret = SECRET }: { event?: string; delivery?: string; secret?: string } = {},
) {
  const raw = JSON.stringify(payload);
  return request(app)
    .post('/api/webhooks/github')
    .set('Content-Type', 'application/json')
    .set('X-GitHub-Event', event)
    .set('X-GitHub-Delivery', delivery)
    .set('X-Hub-Signature-256', sign(raw, secret))
    .send(raw);
}

async function zapFor(userId: string, overrides: { repo?: string; body?: string; enabled?: boolean } = {}) {
  const res = await request(app)
    .post('/api/zaps')
    .set('Cookie', sessionCookie(userId))
    .send({
      name: 'Thank PR authors',
      enabled: overrides.enabled ?? true,
      trigger: { app: 'github', event: 'pull_request.opened', config: { repo: overrides.repo ?? 'octo/repo' } },
      action: {
        app: 'github',
        type: 'pull_request.comment',
        config: { body: overrides.body ?? 'Thanks @{{pull_request.user.login}} for "{{pull_request.title}}"!' },
      },
    });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

const runsOf = async (userId: string, zapId: string) =>
  (await request(app).get(`/api/zaps/${zapId}/runs`).set('Cookie', sessionCookie(userId))).body;

describe('POST /api/webhooks/github: security', () => {
  it('rejects a bad signature', async () => {
    const res = await deliver(prOpened(), { secret: 'wrong' });
    expect(res.status).toBe(401);
  });

  it('rejects a missing signature', async () => {
    const res = await request(app)
      .post('/api/webhooks/github')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'pull_request')
      .send(JSON.stringify(prOpened()));
    expect(res.status).toBe(401);
  });

  it('rejects a body changed after signing', async () => {
    const raw = JSON.stringify(prOpened());
    const res = await request(app)
      .post('/api/webhooks/github')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'pull_request')
      .set('X-GitHub-Delivery', 'd1')
      .set('X-Hub-Signature-256', sign(raw, SECRET))
      .send(raw.replace('Fix typo', 'Evil'));
    expect(res.status).toBe(401);
  });

  it('answers GitHub pings', async () => {
    const res = await deliver({ zen: 'Keep it logically awesome.' }, { event: 'ping' });
    expect(res.body).toMatchObject({ ok: true, pong: true });
  });
});

describe('POST /api/webhooks/github: running Zaps', () => {
  it('comments on the opened PR with the fields filled in, as the Zap owner', async () => {
    const owner = await createTestUser('oleg', 'gho_oleg');
    const zapId = await zapFor(owner);

    const res = await deliver(prOpened());
    expect(res.body).toMatchObject({ matched: 1, ran: 1 });
    expect(gh.comments).toEqual([{ repo: 'octo/repo', number: 7, body: 'Thanks @petro for "Fix typo"!', token: 'gho_oleg' }]);

    const [run] = await runsOf(owner, zapId);
    expect(run).toMatchObject({
      status: 'success',
      trigger: { repo: 'octo/repo', number: 7, title: 'Fix typo' },
      resultUrl: 'https://github.com/octo/repo/pull/7#issuecomment-1',
    });
  });

  it('comments once when GitHub redelivers the same event', async () => {
    const owner = await createTestUser();
    await zapFor(owner);
    await deliver(prOpened(), { delivery: 'same-delivery' });
    const again = await deliver(prOpened(), { delivery: 'same-delivery' });
    expect(again.body).toMatchObject({ matched: 1, ran: 0, skippedDuplicates: 1 });
    expect(gh.comments).toHaveLength(1);
  });

  it('ignores other PR actions and other events', async () => {
    await zapFor(await createTestUser());
    await deliver(prOpened('octo/repo', { action: 'closed' }));
    await deliver(prOpened('octo/repo', { action: 'synchronize' }));
    await deliver({ action: 'opened', issue: {}, repository: { full_name: 'octo/repo' } }, { event: 'issues' });
    expect(gh.comments).toHaveLength(0);
  });

  it('only runs enabled Zaps on the matching repository', async () => {
    const owner = await createTestUser();
    await zapFor(owner, { enabled: false });
    await zapFor(owner, { repo: 'octo/other' });
    const res = await deliver(prOpened('octo/repo'));
    expect(res.body.matched).toBe(0);
    expect(gh.comments).toHaveLength(0);
  });

  it('runs each owner\'s Zap with their own token', async () => {
    const alice = await createTestUser('alice', 'gho_alice');
    const bob = await createTestUser('bob', 'gho_bob');
    await zapFor(alice, { body: 'From Alice' });
    await zapFor(bob, { body: 'From Bob' });
    await deliver(prOpened());
    expect(gh.comments.map((c) => [c.body, c.token]).sort()).toEqual([
      ['From Alice', 'gho_alice'],
      ['From Bob', 'gho_bob'],
    ]);
  });

  it('records a failed run instead of crashing when GitHub refuses the comment', async () => {
    const owner = await createTestUser();
    const zapId = await zapFor(owner);
    gh.failComments = 403;
    const res = await deliver(prOpened());
    expect(res.status).toBe(200);
    const [run] = await runsOf(owner, zapId);
    expect(run.status).toBe('error');
    expect(run.error).toContain('Resource not accessible');
  });
});
