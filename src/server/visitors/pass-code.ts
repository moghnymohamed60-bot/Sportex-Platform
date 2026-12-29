import { createHash, createHmac } from 'node:crypto';

/** Without I, L, O and U, so that nobody mistypes a code at the gate. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 16;

/**
 * The code in a visitor's QR: a signature over the pass and its day, 80 bits long.
 * It is worked out again whenever the member looks at it, so the database keeps only a hash.
 */
export function passCode(secret: string, passId: string, visitDay: string): string {
  const signature = createHmac('sha256', secret)
    .update(`visitor-pass:${passId}:${visitDay}`)
    .digest();
  // 256 is a multiple of 32, so every letter is equally likely.
  const letters = [...signature.subarray(0, LENGTH)].map((byte) => ALPHABET[byte % 32]).join('');
  return `SPX-${letters.replace(/(.{4})(?=.)/g, '$1-')}`;
}

/** Accepts what a scanner reads and what a person types, in any case and spacing. */
export function normaliseCode(text: string): string | null {
  const letters = text
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/^SPX/, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (letters.length !== LENGTH || [...letters].some((one) => !ALPHABET.includes(one))) {
    return null;
  }
  return `SPX-${letters.replace(/(.{4})(?=.)/g, '$1-')}`;
}

export const hashCode = (code: string) => createHash('sha256').update(code).digest('hex');
