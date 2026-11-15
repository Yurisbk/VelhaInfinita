// Copy of server/src/utils/sanitizeName.ts: the header must show the same nickname the server stores.
export const NAME_MAX_LENGTH = 20;

const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\u{16FE4}]/gu;
const NOT_ALLOWED = /[^\p{L}\p{M}\p{Nd} _.-]/gu;
const VISIBLE = /[^\p{M} ]/u;

export function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(INVISIBLE, '').replace(NOT_ALLOWED, '').normalize('NFC').replace(/ {2,}/g, ' ').trim();
  const name = Array.from(cleaned).slice(0, NAME_MAX_LENGTH).join('').trim();
  return VISIBLE.test(name) ? name : fallback;
}
