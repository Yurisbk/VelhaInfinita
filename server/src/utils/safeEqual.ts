import crypto from 'crypto';

const sha256 = (s: string): Buffer => crypto.createHash('sha256').update(s).digest();

/** Constant-time secret comparison; hashing both sides first hides the length too. */
export function safeEqual(provided: unknown, expected: string): boolean {
  return typeof provided === 'string' && crypto.timingSafeEqual(sha256(provided), sha256(expected));
}
