import { type InferSchemaType, Schema, model } from 'mongoose';

const userSchema = new Schema(
  {
    githubId: { type: Number, required: true, unique: true },
    login: { type: String, required: true },
    name: { type: String },
    avatarUrl: { type: String },
    /** Encrypted with lib/crypto. Excluded from queries unless explicitly selected. */
    accessToken: { type: String, required: true, select: false },
    scopes: { type: [String], default: [] },
  },
  { timestamps: true },
);

export type User = InferSchemaType<typeof userSchema>;
export const UserModel = model('User', userSchema);

/** Shape returned by the API. Never includes the token. */
export interface PublicUser {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
}

export function toPublicUser(user: { _id: unknown } & Pick<User, 'login' | 'name' | 'avatarUrl'>): PublicUser {
  return {
    id: String(user._id),
    login: user.login,
    name: user.name ?? null,
    avatarUrl: user.avatarUrl ?? null,
  };
}
