import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

export const newUserId = () => new Types.ObjectId().toString();

/** Cookie header for a signed-in user (same secret as vitest.config.ts). */
export const sessionCookie = (userId: string) =>
  `zf_session=${jwt.sign({}, 'test-secret-at-least-8', { subject: userId })}`;
