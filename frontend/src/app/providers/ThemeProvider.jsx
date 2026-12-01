import { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api/httpClient.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { useAuthStore } from '../../stores/auth.store.js';

const ThemeContext = createContext(null);

function resolveIsDark(mode) {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    const stored = localStorage.getItem('dvld_theme');
    return stored === 'dark' || stored === 'light' || stored === 'system' ? stored : 'light';
  });

  useEffect(() => {
    const apply = () => {
      const dark = resolveIsDark(theme);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();

    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    return undefined;
  }, [theme]);

  const setTheme = async (nextTheme) => {
    setThemeState(nextTheme);
    localStorage.setItem('dvld_theme', nextTheme);

    // Sync preference to backend if authenticated
    if (useAuthStore.getState().accessToken) {
      apiRequest(API_ENDPOINTS.AUTH_ME_PREFERENCES, {
        method: 'PATCH',
        body: { theme: nextTheme },
      }).catch(() => {});
    }
  };

  const toggleTheme = () => {
    const isCurrentlyDark = resolveIsDark(theme);
    setTheme(isCurrentlyDark ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: resolveIsDark(theme),
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
