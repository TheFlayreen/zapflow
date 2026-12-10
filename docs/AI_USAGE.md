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
- Catalog-as-contract for apps/triggers/actions; coming-soon apps allowed as drafts but never enabled.
- Comment action declares `requiresTrigger` so it can't be paired with a trigger that has no PR.
- Webhook design: one hook per repo found by URL (no stored ids), run row inserted before the action for
  exactly-once per delivery, hook ensured before saving so a Zap is never "on" without a webhook.
- The dev server subscribes to the smee channel itself: I can't read `.env` (blocked on purpose), and it removes
  a terminal from the setup.
- No separate "frontend"/"backend" skills: conventions live in per-folder CLAUDE.md (always loaded);
  skills only for repeatable procedures. The first feature module is the reference pattern.
- Copilot drafts only: it returns a disabled draft into the normal editor and never saves or enables a Zap.
  A single structured-output call (not an agent loop), validated by the same schema as the editor.
- New actions, not multi-step Zaps: Copilot picks from actions in the catalog; it never invents an action
  (generated code running with the user's token is a security and trust problem). Multi-step stays out of scope.

## Delegated to AI (and how I checked it)
| Area | What AI did | How I verified |
|---|---|---|
| Scaffolding | Angular 21 app, Express/TS skeleton, health endpoint | Built, ran tests, read the code |
| Webhook runner | Signature check, runner, run log, repo hook lifecycle, smee tunnel, run history UI | 55 backend tests (bad/missing/tampered signature, redelivery, other actions/repos, two owners, GitHub failure, hook add/move/remove); end-to-end: opening PR #4 on this repo posted the comment within ~1 s; a GitHub redelivery of the same event was skipped (still one comment); run visible in the editor |
| Zaps CRUD + editor | Catalog, Zod validation, service/routes, Angular list + editor | 33 backend tests (ownership, validation, in-memory Mongo), 5 frontend tests; created, edited, toggled a Zap and saw a validation error in the browser |
| More GitHub actions | Add labels and Request reviewers: catalog entries, per-item list validation, executors, editor help text; reviewer picker from the repo's collaborators (my idea, instead of typing usernames; I also asked to drop free text so nobody mistypes a login, hide myself from the list, and explain when I'm the only collaborator) | 8 new backend tests (incl. collaborators endpoint, bots filtered), 2 frontend tests (picker only, no text field; unknown names from a draft removable; only-you notice); picker showed the real collaborators in the browser; labels trimmed and de-duplicated, too long / too many, author skipped, only-author run error, non-collaborator 422 shown, invalid usernames and placeholders rejected; Copilot drafted a labels Zap in the browser with no Copilot code changes |
| Copilot | Anthropic SDK call with a Zod output schema, catalog prompt, draft → editor flow, panel UI | 10 backend tests with a mocked Claude client (draft is disabled and nothing saved, catalog/repos in the prompt, unknown ids flagged, missing repo flagged, refusal/truncation/bad key/no repos), 1 frontend test (draft goes to the editor, no save call); in the browser: the missing-key and API-billing errors showed as readable messages; a live call with "When a pull request is opened in TheFlayreen/zapflow, comment thanks" opened the editor with GitHub PR opened → comment, the right repo, `Thanks for opening this pull request, @{{pull_request.user.login}}!…`, switch Off; the Zap list was unchanged (nothing saved) |
| GitHub OAuth | Routes, session helpers, crypto, login page, guards | 15 backend tests (CSRF state, forged JWT, token never returned), 3 frontend tests; manual sign-in, sign-out, re-sign-in in the browser; checked Mongo (token encrypted), /me (no token), cookie not readable from JS, no token in logs |

## Where AI was wrong / I overrode it
<!-- Concrete examples are the most useful part of this file. -->
- The OAuth token exchange called `res.json()` without checking the status. During a GitHub outage the token
  endpoint returned a 500 HTML page, so sign-in failed with a confusing `SyntaxError` in the logs. Found it from the
  log, confirmed with a direct request to GitHub, then made GitHub 5xx / non-JSON / network errors a clear
  "GitHub is having trouble" message (tested).
- Assumed the Claude Pro subscription would cover the API key; it doesn't (API is billed separately), so the
  first live Copilot call failed with "credit balance too low" until API credits were added.
- The first Copilot service let the SDK read `ANTHROPIC_API_KEY` straight from `process.env`, against the
  project rule that all config goes through `config/env.ts`. Changed to pass `env.ANTHROPIC_API_KEY` explicitly.
- First OAuth draft built the callback URL from `PUBLIC_URL`, which in dev is the smee tunnel: the browser
  would have been sent to smee after GitHub sign-in. Split into `API_URL` (browser) and `PUBLIC_URL` (webhooks).
- Angular: latest CLI needs Node 22.22+; pinned Angular 21 instead of asking everyone to upgrade Node.
- Skill named `verify` clashed with a built-in and never showed up; renamed to `verify-change`.
- Editor draft waited for the catalog with an untyped cast hack (`inject_apps_ready`); replaced with awaiting the shared `apps$`.
- Editor template used a `#ta` ref outside the block it was declared in (compile error); moved the chips into that block.
- After deleting files the Angular dev server served a stale bundle (old Home, no user in the top bar); clearing
  `.angular/cache` and restarting fixed it. Not a code bug, but worth knowing before the demo.
- My setup instructions for the OAuth step only mentioned `JWT_SECRET`, so `GITHUB_WEBHOOK_SECRET` was empty and
  turning the Zap on failed (safely). Added it explicitly to the README setup.
- The list switch stayed green after a failed "turn on": re-emitting the same `[checked]` value doesn't touch the DOM.
  Fixed by resetting the input directly.
- Pings and rejected signatures weren't logged, so I couldn't tell if smee delivered anything. Added both logs;
  that is how the tunnel was confirmed before opening the PR.
