# ZapFlow: project context for AI assistants

Take-home exercise: a small workflow automation app inspired by Zapier's Zaps (trigger + action).
NOT a Zapier clone: no marketplace, billing, teams, multi-step Zaps.

## Must work end to end (priority order)
1. Sign in with GitHub (OAuth).
2. Create a Zap: GitHub "pull request opened" → "comment on that same pull request".
3. Opening a real PR on the user's repo makes the comment appear.
4. Zaps belong to the signed-in user; builder can list, create, edit (name, on/off, trigger, action, field mapping).
5. App picker shows several developer tools; only GitHub runs, others are shown as "coming soon".
6. Bonus: Copilot drafts a Zap from natural language; the user reviews it and turns it on.
   Copilot never enables or saves a Zap by itself.

Anything not on this list is out of scope unless the user asks. Prefer finishing #1–#4 over polish.

## Stack and layout
- `backend/`: Node 22, Express 5, Mongoose 9, Zod 4, TypeScript (ESM, `NodeNext`), Vitest + supertest. See `backend/CLAUDE.md`.
- `frontend/`: Angular 21 (standalone, signals, zoneless, new control flow), Vitest. See `frontend/CLAUDE.md`.
- MongoDB via `docker compose up -d mongo`.
- No npm workspaces: each package installs on its own (`npm run install:all`).

## Commands
- Everything: `npm run check` (root)
- Backend: `npm --prefix backend run dev | typecheck | test | build`
- Frontend: `npm --prefix frontend start | run build | test -- --watch=false`

## Working rules
- New features follow the reference module: `backend/src/modules/zaps` (model, Zod schema, service, routes, tests)
  and `frontend/src/app/features/zaps` + `frontend/src/app/core/api` (typed service per resource).
- TypeScript everywhere, `strict` on. No `any` unless commented with why.
- Small, focused changes. Don't refactor unrelated code or add dependencies without saying why.
- Run the `verify-change` skill (typecheck + tests + build) before saying something is done.
- Write a test for backend logic that matters: webhook signature, Zap matching, template rendering, ownership checks.
- Never commit secrets. Config goes through `backend/src/config/env.ts`; new variables also go in `backend/.env.example`.
- Never log tokens, cookies or webhook secrets.

## Git workflow
- `main` stays runnable. Work on short branches: `feat/…`, `fix/…`, `chore/…`, `docs/…`.
- Conventional commits (`feat(backend): …`, `fix(frontend): …`), one logical change per commit.
- Open a PR per branch with a short description: what, why, how tested.
- Don't rewrite pushed history.

## AI usage log
The reviewers will ask what was decided vs. delegated. When a notable decision is made or an AI
suggestion is rejected, add a line to `docs/AI_USAGE.md`.
