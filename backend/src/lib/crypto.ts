import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * AES-256-GCM for secrets we must store and later use (GitHub access tokens).
 * The key is derived from JWT_SECRET with HKDF so the app needs one secret, not two.
 * Trade-off: rotating JWT_SECRET also invalidates stored tokens (users sign in again).
 */
const key = Buffer.from(hkdfSync('sha256', env.JWT_SECRET, 'zapflow', 'token-encryption', 32));

/** Returns `iv.authTag.ciphertext`, each base64url. */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
}

export function decrypt(payload: string): string {
  const [iv, tag, data] = payload.split('.').map((p) => Buffer.from(p, 'base64url'));
  if (!iv || !tag || !data) throw new Error('Malformed encrypted payload');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
