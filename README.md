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
2. **Public URL for webhooks**: GitHub can't reach `localhost`. Create a channel at https://smee.io,
   set `PUBLIC_URL` in `backend/.env` to it, and run `SMEE_URL=<channel> npm run smee`.
   `API_URL` stays `http://localhost:3000`: it is where the *browser* returns after GitHub sign-in.
3. `JWT_SECRET` and `GITHUB_WEBHOOK_SECRET`: `openssl rand -hex 32`.

## Run

```bash
npm run dev:api   # http://localhost:3000
npm run dev:web   # http://localhost:4200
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
- **`API_URL` vs `PUBLIC_URL`.** The browser and GitHub reach the backend at different URLs in dev (localhost vs
  smee tunnel), so they are configured separately.

## What I'd do next

_Filled in at the end._

## Troubleshooting

- `npm install` fails with `Cannot read properties of null (reading 'edgesOut')`: an npm bug when there is
  no lockfile. Lockfiles are committed, so this shouldn't happen; if it does, run `npm install --legacy-peer-deps`.
