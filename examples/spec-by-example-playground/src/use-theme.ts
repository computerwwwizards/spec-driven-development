import { useEffect, useState, useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const enum ThemeStorage {
  Key = 'spec-playground-theme',
}

/** Follows the system setting until the user picks a theme, then remembers the pick. */
export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const [picked, setPicked] = useState<Theme | undefined>(readPickedTheme);
  const systemTheme = useSyncExternalStore(subscribeToSystemTheme, readSystemTheme);
  const theme = picked ?? systemTheme;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
  }, [theme]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(ThemeStorage.Key, next);
    setPicked(next);
  };

  return { theme, toggleTheme };
}

function readPickedTheme(): Theme | undefined {
  const stored = localStorage.getItem(ThemeStorage.Key);

  return stored === 'light' || stored === 'dark' ? stored : undefined;
}

function darkQuery(): MediaQueryList {
  return window.matchMedia('(prefers-color-scheme: dark)');
}

function readSystemTheme(): Theme {
  return darkQuery().matches ? 'dark' : 'light';
}

function subscribeToSystemTheme(onChange: () => void): () => void {
  const query = darkQuery();
  query.addEventListener('change', onChange);

  return () => query.removeEventListener('change', onChange);
}
