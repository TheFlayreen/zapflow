import { describe, expect, it } from 'vitest';
import { isValidSignature, sign } from '../src/modules/webhooks/signature.js';

describe('isValidSignature', () => {
  const body = Buffer.from('{"action":"opened"}');

  it('accepts the signature GitHub would send', () => {
    expect(isValidSignature(body, sign(body, 's3cret'), 's3cret')).toBe(true);
  });

  it.each([undefined, '', 'sha1=abc', 'sha256=', 'sha256=deadbeef'])('rejects %s', (header) => {
    expect(isValidSignature(body, header, 's3cret')).toBe(false);
  });

  it('rejects a signature made with another secret', () => {
    expect(isValidSignature(body, sign(body, 'other'), 's3cret')).toBe(false);
  });
});
