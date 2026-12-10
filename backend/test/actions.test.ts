import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { sign } from '../src/modules/webhooks/signature.js';
import { useTestDb } from './helpers/db.js';
import { type FakeGithub, fakeGithub } from './helpers/github.js';
import { createTestUser, sessionCookie } from './helpers/session.js';

useTestDb();
const app = createApp();
let gh: FakeGithub;
beforeEach(() => {
  gh = fakeGithub();
});
afterEach(() => vi.unstubAllGlobals());

const prOpened = {
  action: 'opened',
  number: 7,
  pull_request: { number: 7, title: 'Fix typo', html_url: 'https://github.com/octo/repo/pull/7', user: { login: 'petro' } },
  repository: { full_name: 'octo/repo' },
};

const deliver = () => {
  const raw = JSON.stringify(prOpened);
  return request(app)
    .post('/api/webhooks/github')
    .set('Content-Type', 'application/json')
    .set('X-GitHub-Event', 'pull_request')
    .set('X-GitHub-Delivery', crypto.randomUUID())
    .set('X-Hub-Signature-256', sign(raw, 'test-webhook-secret'))
    .send(raw);
};

const saveZap = (userId: string, type: string, config: Record<string, string>, enabled = true) =>
  request(app)
    .post('/api/zaps')
    .set('Cookie', sessionCookie(userId))
    .send({
      name: 'PR helper',
      enabled,
      trigger: { app: 'github', event: 'pull_request.opened', config: { repo: 'octo/repo' } },
      action: { app: 'github', type, config },
    });

const runsOf = async (userId: string, zapId: string) =>
  (await request(app).get(`/api/zaps/${zapId}/runs`).set('Cookie', sessionCookie(userId))).body;

describe('Add labels action', () => {
  it('adds the labels to the opened PR, trimmed and without duplicates', async () => {
    const owner = await createTestUser('oleg', 'gho_oleg');
    const zap = await saveZap(owner, 'pull_request.add_labels', { labels: ' needs-review, triage ,needs-review' });
    expect(zap.status).toBe(201);

    expect((await deliver()).body).toMatchObject({ matched: 1, ran: 1 });
    expect(gh.labels).toEqual([{ repo: 'octo/repo', number: 7, labels: ['needs-review', 'triage'] }]);
    const [run] = await runsOf(owner, zap.body.id);
    expect(run).toMatchObject({ status: 'success', resultUrl: 'https://github.com/octo/repo/pull/7' });
  });

  it('rejects labels that are too long or too many', async () => {
    const owner = await createTestUser();
    const long = await saveZap(owner, 'pull_request.add_labels', { labels: 'x'.repeat(51) }, false);
    expect(long.status).toBe(400);
    expect(long.body.issues[0]).toMatchObject({ path: 'action.config.labels' });
    const many = await saveZap(owner, 'pull_request.add_labels', { labels: Array.from({ length: 11 }, (_, i) => `l${i}`).join(',') }, false);
    expect(many.body.issues[0].message).toBe('At most 10 items');
  });
});

describe('Request reviewers action', () => {
  it('requests the reviewers and skips the PR author', async () => {
    const owner = await createTestUser('oleg', 'gho_oleg');
    await saveZap(owner, 'pull_request.request_reviewers', { reviewers: 'anna, petro' });

    expect((await deliver()).body).toMatchObject({ ran: 1 });
    expect(gh.reviewRequests).toEqual([{ repo: 'octo/repo', number: 7, reviewers: ['anna'] }]);
  });

  it('records an error instead of failing when only the author was listed', async () => {
    const owner = await createTestUser();
    const zap = await saveZap(owner, 'pull_request.request_reviewers', { reviewers: 'Petro' });
    await deliver();
    expect(gh.reviewRequests).toEqual([]);
    const [run] = await runsOf(owner, zap.body.id);
    expect(run.status).toBe('error');
    expect(run.error).toContain('PR author');
  });

  it('shows GitHub\'s reason when a reviewer is not a collaborator', async () => {
    gh.notCollaborators.add('stranger');
    const owner = await createTestUser();
    const zap = await saveZap(owner, 'pull_request.request_reviewers', { reviewers: 'stranger' });
    await deliver();
    const [run] = await runsOf(owner, zap.body.id);
    expect(run).toMatchObject({ status: 'error' });
    expect(run.error).toContain('collaborators');
  });

  it('rejects things that are not GitHub usernames, including placeholders', async () => {
    const owner = await createTestUser();
    const res = await saveZap(owner, 'pull_request.request_reviewers', { reviewers: 'anna, -bad-, {{pull_request.user.login}}' }, false);
    expect(res.status).toBe(400);
    expect(res.body.issues[0].message).toBe('Not a valid GitHub username: -bad-, {{pull_request.user.login}}');
  });
});

describe('GET /api/github/repos/:owner/:name/collaborators', () => {
  it('lists the people who can review, without bots and without the signed-in user', async () => {
    gh.collaborators.set('octo/repo', [
      { login: 'anna' },
      { login: 'dependabot[bot]', type: 'Bot' },
      { login: 'Me' },
      { login: 'oleg' },
    ]);
    const owner = await createTestUser('me');
    const res = await request(app).get('/api/github/repos/octo/repo/collaborators').set('Cookie', sessionCookie(owner));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { login: 'anna', avatarUrl: 'https://avatars.example/anna' },
      { login: 'oleg', avatarUrl: 'https://avatars.example/oleg' },
    ]);
  });

  it('requires a session and passes GitHub\'s 404 through', async () => {
    expect((await request(app).get('/api/github/repos/octo/repo/collaborators')).status).toBe(401);
    const owner = await createTestUser();
    const res = await request(app).get('/api/github/repos/octo/secret/collaborators').set('Cookie', sessionCookie(owner));
    expect(res.status).toBe(404);
  });
});
