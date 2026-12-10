import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { logger } from '../../lib/logger.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { toPublicUser } from '../users/user.model.js';
import { findUserById, upsertGithubUser } from '../users/user.service.js';
import { GithubUnavailableError, buildAuthorizeUrl, exchangeCodeForToken, fetchGithubProfile } from './github-oauth.js';
import { STATE_COOKIE, clearSessionCookie, clearStateCookie, setSessionCookie, setStateCookie } from './session.js';

export const authRouter = Router();

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Step 1: send the browser to GitHub with a CSRF `state` bound to a short-lived cookie. */
authRouter.get('/github', (_req, res) => {
  const state = randomBytes(16).toString('hex');
  const url = buildAuthorizeUrl(state);
  setStateCookie(res, state);
  res.redirect(url);
});

const CallbackQuery = z.object({
  code: z.string().min(1).optional(),
  state: z.string().min(1).optional(),
  error: z.string().optional(),
});

/** Step 2: GitHub redirects back here; on success we set the session and go to the app. */
authRouter.get('/github/callback', async (req, res) => {
  const { code, state, error } = CallbackQuery.parse(req.query);
  const expectedState: unknown = req.cookies?.[STATE_COOKIE];
  clearStateCookie(res);

  const loginUrl = new URL('/login', env.FRONTEND_URL);
  if (error) {
    loginUrl.searchParams.set('error', error === 'access_denied' ? 'denied' : 'failed');
    res.redirect(loginUrl.toString());
    return;
  }
  if (!code || !state || typeof expectedState !== 'string' || !safeEqual(state, expectedState)) {
    throw new HttpError(400, 'Invalid OAuth state');
  }

  try {
    const { accessToken, scopes } = await exchangeCodeForToken(code);
    const profile = await fetchGithubProfile(accessToken);
    const user = await upsertGithubUser(profile, accessToken, scopes);
    setSessionCookie(res, String(user._id));
    logger.info({ userId: String(user._id), login: user.login }, 'User signed in');
    res.redirect(env.FRONTEND_URL);
  } catch (err) {
    if (err instanceof GithubUnavailableError) {
      logger.warn({ reason: err.message }, 'GitHub sign-in failed: GitHub is unavailable');
      loginUrl.searchParams.set('error', 'github_down');
    } else {
      logger.warn({ err }, 'GitHub sign-in failed');
      loginUrl.searchParams.set('error', 'failed');
    }
    res.redirect(loginUrl.toString());
  }
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await findUserById(req.userId!);
  if (!user) {
    clearSessionCookie(res);
    throw new HttpError(401, 'Not signed in');
  }
  res.json(toPublicUser(user));
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});
