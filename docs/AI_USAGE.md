# How AI was used

The brief allows any AI use and asks us to explain what was decided vs. delegated.
This file is kept up to date while working, not written afterwards.

## Tools
- Claude Code (desktop app): scaffolding, boilerplate, drafting code and docs.
- Project AI context lives in `CLAUDE.md`, `backend/CLAUDE.md`, `frontend/CLAUDE.md` and `.claude/skills/`.

## Decided by me
<!-- Architecture, trade-offs, scope cuts: the things I'd defend in review. -->
- MEAN monorepo with separate `backend/` and `frontend/`, no npm workspaces (keep installs simple).
- Auth design: OAuth App (not GitHub App) for speed, session in httpOnly cookie, token encrypted at rest.
- No separate "frontend"/"backend" skills: conventions live in per-folder CLAUDE.md (always loaded);
  skills only for repeatable procedures. The first feature module is the reference pattern.

## Delegated to AI (and how I checked it)
| Area | What AI did | How I verified |
|---|---|---|
| Scaffolding | Angular 21 app, Express/TS skeleton, health endpoint | Built, ran tests, read the code |
| GitHub OAuth | Routes, session helpers, crypto, login page, guards | 15 backend tests (CSRF state, forged JWT, token never returned), 3 frontend tests; manual sign-in, sign-out, re-sign-in in the browser; checked Mongo (token encrypted), /me (no token), cookie not readable from JS, no token in logs |

## Where AI was wrong / I overrode it
<!-- Concrete examples are the most useful part of this file. -->
- First OAuth draft built the callback URL from `PUBLIC_URL`, which in dev is the smee tunnel: the browser
  would have been sent to smee after GitHub sign-in. Split into `API_URL` (browser) and `PUBLIC_URL` (webhooks).
- Angular: latest CLI needs Node 22.22+; pinned Angular 21 instead of asking everyone to upgrade Node.
- Skill named `verify` clashed with a built-in and never showed up; renamed to `verify-change`.
