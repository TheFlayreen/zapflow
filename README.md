# ZapFlow

A small workflow automation app inspired by Zapier's Zaps: **a trigger plus an action**.
The flow that works end to end is **GitHub → pull request opened → comment on that pull request**.

Stack: **TypeScript** on **MongoDB · Express · Angular · Node.js**.

> Time log (honor system): started `__:__`, stopped `__:__`.

## Repository layout

```
backend/    Express + Mongoose API (TypeScript, ESM, Vitest)
frontend/   Angular 21 app (standalone components, signals, Vitest)
docs/       AI usage notes and decisions
.claude/    AI assistant configuration: settings and project skills
CLAUDE.md   Project context for AI assistants (also see backend/ and frontend/)
```

## Prerequisites

- Node.js **22.12+**
- Docker (for MongoDB), or a MongoDB you can reach
- A GitHub account and a repo you control for testing

## Setup

```bash
npm run install:all
cp backend/.env.example backend/.env   # then fill in the values below
npm run db:up
```

1. **GitHub OAuth App**: https://github.com/settings/developers → *New OAuth App*
   - Homepage URL: `http://localhost:4200`
   - Authorization callback URL: `http://localhost:3000/api/auth/github/callback` (= `API_URL` + `/api/auth/github/callback`)
   - Put the client ID and a generated client secret in `backend/.env`.
2. **Public URL for webhooks**: GitHub can't reach `localhost`. Open https://smee.io/new and put the channel URL
   in `PUBLIC_URL` in `backend/.env`. In development the API subscribes to that channel itself and forwards
   deliveries to `/api/webhooks/github`: no separate smee process. `API_URL` stays `http://localhost:3000`:
   it is where the *browser* returns after GitHub sign-in.
3. `JWT_SECRET` and `GITHUB_WEBHOOK_SECRET`: generate each with `openssl rand -hex 32`. Without the webhook
   secret, GitHub Zaps can be saved but not turned on.
4. *(Optional, Copilot)* `ANTHROPIC_API_KEY`: an API key from https://platform.claude.com. Without it the rest of the
   app works and the Copilot panel says it isn't configured. Restart `dev:api` after editing `.env`.

## Run

```bash
npm run dev:api   # http://localhost:3000 (also forwards the smee channel)
npm run dev:web   # http://localhost:4200
```

## Try the Zap

1. Open http://localhost:4200 and sign in with GitHub.
2. **Create Zap** → Trigger *GitHub · Pull request opened* on a repo you administer →
   Action *GitHub · Comment on pull request*, e.g. `Thanks @{{pull_request.user.login}}!` → turn it **On** → Save.
   Other GitHub actions: *Add labels to pull request* (missing labels are created) and *Request reviewers*
   (picked from the repo's collaborators, never typed, and without you: you can't review your own PRs;
   the PR author is skipped).
   Turning it on adds a `pull_request` webhook to the repo (repo → Settings → Webhooks).
3. Open a pull request on that repo. The comment appears within seconds; the run shows up under
   *Recent runs* in the Zap editor (with a link to the comment, or the error).

## Try the Copilot

On *My Zaps*, describe a Zap (e.g. *"When a pull request is opened in TheFlayreen/zapflow, comment thanks"*) →
**Draft Zap**. The draft opens in the normal editor, **off**, with Copilot's explanation and any fields still to
fill in highlighted. Review it, turn it on yourself, Save. Copilot never saves or enables anything.

## How it works

```
GitHub ──webhook──▶ smee.io channel ──▶ API /api/webhooks/github
                                         │ verify X-Hub-Signature-256 (raw body)
                                         │ pull_request + opened → enabled Zaps on that repo
                                         │ insert ZapRun (zap, delivery) — unique, so redeliveries don't re-run
                                         ▼
                           render {{fields}} → POST /repos/:repo/issues/:n/comments (owner's token)
```

## Checks

```bash
npm run check     # backend typecheck + tests, frontend build + tests
```

## Decisions & trade-offs

- **Auth: GitHub OAuth App + httpOnly session cookie.** The API keeps the GitHub token server-side
  (AES-256-GCM encrypted in Mongo); the browser only holds a signed 7-day JWT cookie (`SameSite=Lax`).
  No token in `localStorage`, so XSS can't steal it. OAuth `state` is checked against a short-lived cookie (CSRF).
- **Scope `repo`.** Needed to create the PR webhook and comment, including on private repos. It's broad:
  a GitHub App with per-repo permissions is the better long-term choice but takes longer to set up.
- **The app catalog is the contract.** `backend/src/modules/apps/catalog.ts` lists apps, triggers, actions and their
  config fields. The picker, Zap validation, the runner and the Copilot all read it, so they can't drift apart.
  Adding an action means a catalog entry plus an executor: *Add labels* and *Request reviewers* appeared in the
  picker, validation and Copilot without touching those parts. List fields (labels, usernames) are validated per item.
- **Several dev tools, one that runs.** GitLab, Jira, Linear, Slack and Sentry appear as "coming soon": a Zap with them
  can be saved as a draft, but the API refuses to turn it on. Shows where the product goes without pretending it works.
- **Field mapping = `{{path}}` placeholders** over the trigger payload, picked from chips with a live preview. The API
  rejects placeholders the trigger doesn't provide, and rendering reads own properties only (no expression evaluation).
- **Ownership.** `userId` comes only from the session; another user's Zap is a 404 (not 403) so ids aren't confirmed.
- **One webhook per repo, found by URL.** Turning a GitHub Zap on makes sure the repo has our `pull_request` hook
  (created with the owner's token, so they need admin rights; if that fails the Zap isn't saved as on). The last
  Zap turning off removes it. No hook ids are stored, so it's idempotent and recovers if someone deletes the hook.
- **Exactly-once per delivery.** A `ZapRun` row is inserted *before* the action with a unique `(zapId, deliveryId)`;
  GitHub redeliveries hit the index and are skipped instead of posting a second comment.
- **Synchronous runs.** The webhook handler runs the matching Zaps before answering GitHub (one API call each, well
  within GitHub's 10 s timeout). With more actions this would move to a queue with retries.
- **Copilot = one structured-output call, not an agent.** `POST /api/copilot/draft` sends the catalog (cached system
  prompt) and the user's repos to Claude Opus 5.5 at low effort and gets JSON in a fixed Zod schema back. The result
  goes through the *same* `ZapInput` validation as the editor; invalid ids or a missing repo come back as issues for
  the editor to show, not as a saved Zap. It always returns `enabled: false` and writes nothing: a human reviews and
  turns it on. Refusals use the API's server-side fallback; errors map to 422/429/502/503 with readable messages.
- **`API_URL` vs `PUBLIC_URL`.** The browser and GitHub reach the backend at different URLs in dev (localhost vs
  smee tunnel), so they are configured separately.

## What I'd do next

- **GitHub App** instead of an OAuth App: per-repo permissions instead of the broad `repo` scope, and one
  app-level webhook instead of a hook per repository.
- **Queue + retries** for runs (e.g. BullMQ or a Mongo-backed job collection), with backoff on GitHub 5xx/rate limits.
- **Production webhook URL** instead of smee (smee re-serializes the JSON body; fine for GitHub's payloads, but a
  direct endpoint is the robust option for signature checks).
- More triggers/actions per the catalog (the shape already supports them), and a real second app.

## Troubleshooting

- **The Zap doesn't fire**: see `.claude/skills/debug-github-webhook/SKILL.md` for the step-by-step checklist
  (Zap on → hook on the repo → recent deliveries on GitHub → API logs → the run's error).
- `npm install` fails with `Cannot read properties of null (reading 'edgesOut')`: an npm bug when there is
  no lockfile. Lockfiles are committed, so this shouldn't happen; if it does, run `npm install --legacy-peer-deps`.

## Time

- Started: 16:30 - UTC+2 (Kyiv)
- Finished: 20:15 - UTC+2 (Kyiv)