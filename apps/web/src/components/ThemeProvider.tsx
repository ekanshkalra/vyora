'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export type ThemeMode = 'dark' | 'light';

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  setTheme: () => {},
  toggleTheme: () => {}
});

function applyThemeToDocument(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === 'light') {
    root.classList.add('light');
    root.classList.remove('dark');
  } else {
    root.classList.remove('light');
    root.classList.add('dark');
  }
  try {
    localStorage.setItem('vyora-theme', mode);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>('dark');
  const themeRef = useRef<ThemeMode>('dark');

  useEffect(() => {
    const initial: ThemeMode = document.documentElement.classList.contains('light') ? 'light' : 'dark';
    themeRef.current = initial;
    setThemeState(initial);
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    themeRef.current = next;
    setThemeState(next);
    applyThemeToDocument(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = themeRef.current === 'dark' ? 'light' : 'dark';
    themeRef.current = next;
    setThemeState(next);
    applyThemeToDocument(next);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
