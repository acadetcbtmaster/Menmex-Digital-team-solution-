import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export type AppThemeId = 'light' | 'dark';

const STORAGE_KEY = 'menmex_portal_theme_v2';
const LEGACY_STORAGE_KEY = 'menmex_app_theme_v1';

interface ThemeContextValue {
  theme: AppThemeId;
  isDarkTheme: boolean;
  setTheme: (theme: AppThemeId) => void;
  toggleTheme: () => void;
  resetTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function loadStoredTheme(): AppThemeId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'dark' || raw === 'light') return raw;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.theme === 'dark' || parsed?.theme === 'light') return parsed.theme;
    }

    // Respect prior theme selection when upgrading from the previous theme switcher
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (legacy?.theme === 'navy' || legacy?.theme === 'black' || legacy?.theme === 'green') {
        return 'dark';
      }
      return 'light';
    }

    // Fall back to system preference if no saved theme exists
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  } catch {
    return 'light';
  }
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<AppThemeId>(() => loadStoredTheme());

  const persistTheme = useCallback((nextTheme: AppThemeId) => {
    setThemeState(nextTheme);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ theme: nextTheme }));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const isDarkTheme = theme === 'dark';

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-app-theme', theme);
    root.removeAttribute('data-has-bg-photo');
    if (isDarkTheme) {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [theme, isDarkTheme]);

  const setTheme = useCallback(
    (nextTheme: AppThemeId) => {
      persistTheme(nextTheme);
    },
    [persistTheme]
  );

  const toggleTheme = useCallback(() => {
    persistTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, persistTheme]);

  const resetTheme = useCallback(() => {
    persistTheme('light');
  }, [persistTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDarkTheme,
        setTheme,
        toggleTheme,
        resetTheme
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
