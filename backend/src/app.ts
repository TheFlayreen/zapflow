import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { appsRouter } from './modules/apps/apps.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { copilotRouter } from './modules/copilot/copilot.routes.js';
import { githubRouter } from './modules/github/github.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { webhooksRouter } from './modules/webhooks/webhooks.routes.js';
import { zapsRouter } from './modules/zaps/zaps.routes.js';

/**
 * Builds the Express app without starting it, so tests can mount it with
 * supertest. Feature routers are mounted under /api/<feature>.
 *
 * NOTE: the GitHub webhook route must be mounted BEFORE express.json(),
 * with express.raw(), because signature verification needs the raw body.
 */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));

  app.use('/api/webhooks', webhooksRouter); // raw body, see note above

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/apps', appsRouter);
  app.use('/api/github', githubRouter);
  app.use('/api/zaps', zapsRouter);
  app.use('/api/copilot', copilotRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
