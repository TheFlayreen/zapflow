import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { parse } = vi.hoisted(() => ({ parse: vi.fn() }));

// Replace only the network call; keep the SDK's real error classes for instanceof checks.
vi.mock('@anthropic-ai/sdk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@anthropic-ai/sdk')>();
  class FakeAnthropic extends actual.default {
    constructor() {
      super({ apiKey: 'test-key' });
      (this as unknown as { beta: unknown }).beta = { messages: { parse } };
    }
  }
  return { ...actual, default: FakeAnthropic };
});

const { default: Anthropic } = await import('@anthropic-ai/sdk');
const { createApp } = await import('../src/app.js');
const { COPILOT_MODEL } = await import('../src/modules/copilot/copilot.service.js');
const { useTestDb } = await import('./helpers/db.js');
const { fakeGithub } = await import('./helpers/github.js');
const { createTestUser, sessionCookie } = await import('./helpers/session.js');

useTestDb();
const app = createApp();

const modelSays = (parsed_output: unknown, stop_reason = 'end_turn') =>
  parse.mockResolvedValueOnce({ stop_reason, parsed_output, content: [] });

const thanksDraft = (repo = 'octo/repo') => ({
  name: 'Thank PR authors',
  trigger: { app: 'github', event: 'pull_request.opened', config: [{ key: 'repo', value: repo }] },
  action: {
    app: 'github',
    type: 'pull_request.comment',
    config: [{ key: 'body', value: 'Thanks @{{pull_request.user.login}}!' }],
  },
  explanation: 'Comments on every new pull request in octo/repo.',
});

let cookie: string;
beforeEach(async () => {
  const gh = fakeGithub();
  gh.repos = ['octo/repo', 'octo/other'];
  cookie = sessionCookie(await createTestUser());
});
afterEach(() => {
  vi.unstubAllGlobals();
  parse.mockReset();
});

const ask = (prompt: unknown) => request(app).post('/api/copilot/draft').set('Cookie', cookie).send({ prompt });

describe('POST /api/copilot/draft', () => {
  it('requires a session', async () => {
    expect((await request(app).post('/api/copilot/draft').send({ prompt: 'hi there' })).status).toBe(401);
  });

  it('validates the prompt', async () => {
    expect((await ask('')).status).toBe(400);
    expect((await ask('x'.repeat(1001))).status).toBe(400);
    expect(parse).not.toHaveBeenCalled();
  });

  it('turns a request into a valid, disabled draft and saves nothing', async () => {
    modelSays(thanksDraft());
    const res = await ask('When a pull request is opened in octo/repo, comment thanks');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      draft: {
        name: 'Thank PR authors',
        enabled: false,
        trigger: { app: 'github', event: 'pull_request.opened', config: { repo: 'octo/repo' } },
        action: { app: 'github', type: 'pull_request.comment', config: { body: 'Thanks @{{pull_request.user.login}}!' } },
      },
      explanation: 'Comments on every new pull request in octo/repo.',
      issues: [],
    });
    const zaps = await request(app).get('/api/zaps').set('Cookie', cookie);
    expect(zaps.body).toEqual([]);
  });

  it('sends the catalog, the request and the user\'s repos to the model', async () => {
    modelSays(thanksDraft());
    await ask('comment thanks on new PRs');

    const params = parse.mock.calls[0]![0];
    expect(params.model).toBe(COPILOT_MODEL);
    expect(params.fallbacks).toBe('default');
    expect(params.output_config.effort).toBe('low');
    const system = params.system[0].text as string;
    expect(system).toContain('"pull_request.opened"');
    expect(system).toContain('{{pull_request.user.login}}');
    expect(system).toContain('"available": false');
    expect(system).toContain('"pull_request.add_labels"');
    expect(system).toContain('comma-separated list of GitHub usernames');
    const user = params.messages[0].content as string;
    expect(user).toContain('- octo/repo');
    expect(user).toContain('comment thanks on new PRs');
  });

  it('returns the draft with issues when something still needs filling in', async () => {
    modelSays(thanksDraft(''));
    const res = await ask('comment thanks on new pull requests');
    expect(res.status).toBe(200);
    expect(res.body.draft.enabled).toBe(false);
    expect(res.body.issues).toEqual([{ path: 'trigger.config.repo', message: 'Repository is required' }]);
  });

  it('flags ids the catalog does not have instead of trusting the model', async () => {
    modelSays({ ...thanksDraft(), action: { app: 'github', type: 'merge_pull_request', config: [] } });
    const res = await ask('merge every PR automatically');
    expect(res.body.issues.map((i: { path: string }) => i.path)).toContain('action.type');
  });

  it('answers 422 when the model declines', async () => {
    modelSays(null, 'refusal');
    expect((await ask('something it should refuse')).status).toBe(422);
  });

  it('answers 502 when the output was cut off', async () => {
    modelSays(null, 'max_tokens');
    expect((await ask('comment thanks')).status).toBe(502);
  });

  it('answers 503 when the API key is missing or invalid', async () => {
    parse.mockRejectedValueOnce(new Anthropic.AuthenticationError(401, undefined, 'invalid x-api-key', new Headers()));
    const res = await ask('comment thanks');
    expect(res.status).toBe(503);
    expect(res.body.error).toContain('not configured');
  });

  it('still drafts when the repo list cannot be loaded', async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ message: 'boom' }, { status: 500 })));
    modelSays(thanksDraft(''));
    const res = await ask('comment thanks');
    expect(res.status).toBe(200);
    expect(parse.mock.calls[0]![0].messages[0].content).toContain('(none found)');
  });
});
