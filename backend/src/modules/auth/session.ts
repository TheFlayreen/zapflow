import type { CookieOptions, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';

export const SESSION_COOKIE = 'zf_session';
export const STATE_COOKIE = 'zf_oauth_state';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const baseCookie: CookieOptions = {
  httpOnly: true,
  // Lax: sent on the top-level redirect back from GitHub, not on cross-site POSTs.
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/',
};

export function setSessionCookie(res: Response, userId: string) {
  const token = jwt.sign({}, env.JWT_SECRET, { subject: userId, expiresIn: SESSION_TTL_SECONDS });
  res.cookie(SESSION_COOKIE, token, { ...baseCookie, maxAge: SESSION_TTL_SECONDS * 1000 });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, baseCookie);
}

export function setStateCookie(res: Response, state: string) {
  res.cookie(STATE_COOKIE, state, { ...baseCookie, maxAge: 10 * 60 * 1000 });
}

export function clearStateCookie(res: Response) {
  res.clearCookie(STATE_COOKIE, baseCookie);
}

/** Returns the user id from a valid session token, or null. */
export function readSession(token: unknown): string | null {
  if (typeof token !== 'string' || !token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    return typeof payload === 'object' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}
