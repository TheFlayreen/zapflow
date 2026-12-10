# Backend (Express + Mongoose + TypeScript)

## Structure
```
src/
  index.ts            bootstrap: connect Mongo, listen, graceful shutdown
  app.ts              createApp(): middleware + routers (no listen, used by tests)
  config/env.ts       Zod-validated env; import `env` from here, never read process.env elsewhere
  db/mongo.ts         connect/disconnect
  lib/                logger (pino, redacts secrets), HttpError
  middleware/         error handler, auth (requireAuth) when added
  modules/<feature>/  one folder per feature:
    <feature>.routes.ts    Express Router, thin: parse input with Zod, call service, send JSON
    <feature>.service.ts   business logic, no req/res
    <feature>.model.ts     Mongoose schema + inferred type
test/                 Vitest + supertest
```

## Planned modules
- `auth`: GitHub OAuth (`/api/auth/github`, `/callback`, `/me`, `/logout`), session as signed JWT in an httpOnly cookie.
- `zaps`: CRUD, always scoped by `userId` from the session (never from the request body).
- `apps`: static catalog of apps/triggers/actions for the picker; only GitHub is `available: true`.
- `webhooks`: `POST /api/webhooks/github`, raw body, verify `X-Hub-Signature-256`, dedupe by `X-GitHub-Delivery`.
- `runs`: log of each Zap execution (success / error) for the UI.
- `copilot`: natural language → Zap draft validated with the same Zod schema as the Zap API.

## Data model (draft)
- `User`: githubId, login, name, avatarUrl, accessToken (never returned by the API)
- `Zap`: userId, name, enabled, trigger `{ app, event, config: { owner, repo } }`, action `{ app, type, config: { body } }`, webhookId
- `ZapRun`: zapId, userId, deliveryId (unique), status, error, createdAt

## Conventions
- ESM: relative imports end in `.js` (`import { env } from '../config/env.js'`).
- Throw `HttpError(status, message)` for expected failures; the error handler turns ZodError into 400.
- Express 5 forwards rejected promises from async handlers, no try/catch wrapper needed.
- Webhook router is mounted before `express.json()` (needs the raw body).
- Compare signatures with `crypto.timingSafeEqual`.
- Field mapping uses `{{path.to.value}}` placeholders over the webhook payload; render missing keys as empty strings, never eval.
