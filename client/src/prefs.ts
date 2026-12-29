/**
 * Viewer preferences (language, theme) in localStorage. They never leave the browser and are not tied to the
 * player. Storage can be blocked (private mode, site data off), so every access is guarded and the site still works.
 */
export const LANG_KEY = 'ttt_lang';
export const THEME_KEY = 'ttt_theme';

export function readPref(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function writePref(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* blocked: the choice lasts for this visit only */ }
}
