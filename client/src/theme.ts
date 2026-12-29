import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { THEME_KEY, readPref, writePref } from './prefs';

export type Theme = 'light' | 'dark';

// Matches --page in index.css: the browser UI (mobile address bar) follows the theme.
const THEME_COLOR: Record<Theme, string> = { dark: '#0f172a', light: '#f1f5f9' };
const LIGHT_QUERY = '(prefers-color-scheme: light)';

function readChoice(): Theme | null {
  const v = readPref(THEME_KEY);
  return v === 'light' || v === 'dark' ? v : null;
}

function systemTheme(): Theme {
  return typeof matchMedia === 'function' && matchMedia(LIGHT_QUERY).matches ? 'light' : 'dark';
}

/**
 * The visitor's theme: their choice, else the system's (followed live). The inline script in index.html applies
 * the same rule before the first paint; this hook keeps `data-theme` on <html> in sync afterwards.
 */
export function useTheme() {
  const [choice, setChoice] = useState<Theme | null>(readChoice);
  const [system, setSystem] = useState<Theme>(systemTheme);
  const theme = choice ?? system;

  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const query = matchMedia(LIGHT_QUERY);
    const onChange = () => setSystem(query.matches ? 'light' : 'dark');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
  }, [theme]);

  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    writePref(THEME_KEY, next);
    setChoice(next);
  }, [theme]);

  return { theme, toggle };
}
