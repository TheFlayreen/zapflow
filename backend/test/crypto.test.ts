import { describe, expect, it } from 'vitest';
import { decrypt, encrypt } from '../src/lib/crypto.js';

describe('token encryption', () => {
  it('round-trips and never stores plaintext', () => {
    const secret = 'gho_exampletoken123';
    const enc = encrypt(secret);
    expect(enc).not.toContain(secret);
    expect(decrypt(enc)).toBe(secret);
  });

  it('uses a fresh IV each time', () => {
    expect(encrypt('same')).not.toBe(encrypt('same'));
  });

  it('rejects tampered ciphertext', () => {
    const [iv, tag, data] = encrypt('value').split('.');
    const flipped = Buffer.from(data!, 'base64url');
    flipped[0] = flipped[0]! ^ 0xff;
    expect(() => decrypt([iv, tag, flipped.toString('base64url')].join('.'))).toThrow();
  });
});
