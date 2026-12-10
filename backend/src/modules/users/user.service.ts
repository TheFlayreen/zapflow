import { decrypt, encrypt } from '../../lib/crypto.js';
import { HttpError } from '../../lib/http-error.js';
import { UserModel } from './user.model.js';

export interface GithubProfile {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
}

export async function upsertGithubUser(profile: GithubProfile, accessToken: string, scopes: string[]) {
  return UserModel.findOneAndUpdate(
    { githubId: profile.id },
    {
      githubId: profile.id,
      login: profile.login,
      name: profile.name,
      avatarUrl: profile.avatar_url,
      accessToken: encrypt(accessToken),
      scopes,
    },
    { upsert: true, returnDocument: 'after' },
  );
}

export async function findUserById(id: string) {
  return UserModel.findById(id);
}

/** Decrypted GitHub token for server-side API calls. Never send it to the client. */
export async function getGithubToken(userId: string): Promise<string> {
  const user = await UserModel.findById(userId).select('+accessToken');
  if (!user) throw new HttpError(401, 'User not found');
  return decrypt(user.accessToken);
}
