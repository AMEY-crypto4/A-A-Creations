import { describe, expect, test } from 'vitest';
import { base32Decode, base32Encode, generateTotpSecret, hotp, otpauthUri, totp, verifyTotp } from '../server/auth/totp.ts';

// RFC 6238 Appendix B, SHA-1 seed "12345678901234567890" (ASCII), 8 digits.
const SEED = Buffer.from('12345678901234567890', 'ascii');
const VECTORS: Array<[number, string]> = [
  [59, '94287082'],
  [1111111109, '07081804'],
  [1111111111, '14050471'],
  [1234567890, '89005924'],
  [2000000000, '69279037'],
  [20000000000, '65353130']
];

describe('TOTP (RFC 6238)', () => {
  test.each(VECTORS)('T=%i gives %s (8 digits, SHA-1)', (seconds, expected) => {
    expect(totp(SEED, seconds * 1000, { digits: 8 })).toBe(expected);
  });

  test.each(VECTORS)('T=%i: the 6-digit code is the last 6 digits', (seconds, expected) => {
    expect(totp(SEED, seconds * 1000)).toBe(expected.slice(-6));
  });

  test('RFC 4226 HOTP vectors', () => {
    const expected = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
    expected.forEach((code, counter) => expect(hotp(SEED, counter)).toBe(code));
  });

  test('base32 round trip and RFC 4648 vectors', () => {
    expect(base32Encode(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(base32Decode('MZXW6YTBOI').toString()).toBe('foobar');
    expect(base32Decode('mzxw 6ytb oi======').toString()).toBe('foobar');
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(secret)).toHaveLength(20);
  });

  test('verify accepts ±1 step, rejects ±2 and replays', () => {
    const secret = base32Encode(SEED);
    const t = 1_700_000_000_000;
    const step = Math.floor(t / 30000);
    expect(verifyTotp(secret, totp(SEED, t), t)).toBe(step);
    expect(verifyTotp(secret, totp(SEED, t - 30000), t)).toBe(step - 1);
    expect(verifyTotp(secret, totp(SEED, t + 30000), t)).toBe(step + 1);
    expect(verifyTotp(secret, totp(SEED, t - 60000), t)).toBeNull();
    expect(verifyTotp(secret, totp(SEED, t + 60000), t)).toBeNull();
    // Replay: once step N is used, the same code is refused.
    expect(verifyTotp(secret, totp(SEED, t), t, { afterStep: step })).toBeNull();
    expect(verifyTotp(secret, 'abcdef', t)).toBeNull();
    expect(verifyTotp(secret, '12345', t)).toBeNull();
  });

  test('otpauth URI has issuer, SHA1, 6 digits, 30 s', () => {
    const uri = otpauthUri('JBSWY3DPEHPK3PXP', 'owner', 'A&A Studio');
    expect(uri).toBe('otpauth://totp/A%26A%20Studio:owner?secret=JBSWY3DPEHPK3PXP&issuer=A%26A%20Studio&algorithm=SHA1&digits=6&period=30');
  });
});
