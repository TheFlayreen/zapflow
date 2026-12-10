import type { RequestHandler } from 'express';
import { HttpError } from '../lib/http-error.js';
import { SESSION_COOKIE, readSession } from '../modules/auth/session.js';

/** Rejects with 401 unless the request carries a valid session cookie; sets req.userId. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const userId = readSession(req.cookies?.[SESSION_COOKIE]);
  if (!userId) {
    next(new HttpError(401, 'Not signed in'));
    return;
  }
  req.userId = userId;
  next();
};
