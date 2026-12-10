---
name: add-integration
description: Add an app, trigger or action to the ZapFlow catalog (app picker), or make an existing "coming soon" app runnable. Use when the user asks to add a tool like GitLab, Jira, Slack or Linear, or a new GitHub event/action.
---

# Add an app / trigger / action

The catalog is the contract between the picker UI, the Zap API validation, the Copilot and the runner.
Keep all four in sync.

1. **Catalog** (`backend/src/modules/apps/`): add the app with `id`, `name`, `icon`, `available`,
   and its triggers/actions. Each trigger/action declares its config fields and, for triggers,
   the sample payload fields offered for field mapping (`{{pull_request.title}}` etc.).
2. **Validation**: the Zap Zod schema must reject trigger/action ids that aren't in the catalog,
   and reject enabling a Zap whose app is not `available`.
3. **Runner** (only if `available: true`): implement the action executor and the trigger matcher.
   Executors receive the rendered config and the owner's credentials; they never read the request.
4. **Copilot**: the catalog is passed into the prompt, so new entries appear automatically; check the
   Copilot still only produces ids that exist.
5. **Frontend**: the picker reads `/api/apps`; nothing to hard-code. Check the editor renders new config fields.
6. Tests: catalog validation + executor (mock the HTTP call). Then run the `verify-change` skill.

Out of scope unless asked: OAuth for non-GitHub apps. Non-GitHub apps stay `available: false`.
