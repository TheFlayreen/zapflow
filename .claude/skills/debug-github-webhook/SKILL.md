---
name: debug-github-webhook
description: Debug the end-to-end GitHub flow when opening a PR does not produce a comment. Use when the Zap doesn't fire, the webhook returns errors, or comments don't appear.
---

# Debug "PR opened → comment" end to end

Walk the chain in order and stop at the first broken link.

1. **Zap**: exists, `enabled: true`, trigger repo matches `owner/repo` exactly, `webhookId` set.
2. **Webhook on GitHub**: repo → Settings → Webhooks. Payload URL must be the smee channel itself in dev
   (`PUBLIC_URL`), or `PUBLIC_URL` + `/api/webhooks/github` otherwise; content type `application/json`,
   events include *Pull requests*. "Recent Deliveries" shows status and lets you redeliver.
   Turning the Zap off and on again recreates a missing hook.
3. **Tunnel**: API logs show "Forwarding webhooks from the smee channel" at startup (dev only).
   Opening the smee channel URL in a browser shows whether GitHub's deliveries arrive there.
4. **Signature**: 401 → `GITHUB_WEBHOOK_SECRET` differs from the secret the hook was created with,
   or the body was parsed before verification (webhook router must use `express.raw`).
5. **Event filter**: only `X-GitHub-Event: pull_request` with `action: "opened"` should run.
   A duplicate `X-GitHub-Delivery` is ignored on purpose.
6. **Action**: check the `ZapRun` record for the error. 403/404 from GitHub → token lacks `repo` scope
   or the user can't access the repo; 401 → token revoked, user must sign in again.
7. After the fix, open a fresh PR (or redeliver) and confirm the comment appears. Say which step was broken.

Never print tokens or secrets while debugging; log ids and status codes only.
