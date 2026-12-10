import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { upsertGithubUser } from '../../src/modules/users/user.service.js';

export const newUserId = () => new Types.ObjectId().toString();

/** Cookie header for a signed-in user (same secret as vitest.config.ts). */
export const sessionCookie = (userId: string) =>
  `zf_session=${jwt.sign({}, 'test-secret-at-least-8', { subject: userId })}`;

let githubId = 1000;

/** A real user row (with an encrypted GitHub token), needed by anything that calls GitHub. */
export async function createTestUser(login = `user${githubId}`, token = `gho_${login}`): Promise<string> {
  const user = await upsertGithubUser({ id: githubId++, login, name: null, avatar_url: '' }, token, ['repo']);
  return String(user._id);
}
