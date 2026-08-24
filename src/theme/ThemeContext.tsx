/**
 * src/theme/ThemeContext.tsx
 * 全局 Theme + Profile Context。
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { themes, type ThemeColors, type ThemeMode } from './theme';
import { loadSettings, saveSettings, type UserProfile } from './storage';

interface ThemeContextValue {
  mode: ThemeMode;
  theme: ThemeColors;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  profile: UserProfile;
  updateProfile: (profile: UserProfile) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');
  const [profile, setProfile] = useState<UserProfile>({ nickname: 'SumMy 用户' });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const settings = await loadSettings();
      setModeState(settings.themeMode);
      setProfile(settings.profile);
      setReady(true);
    })();
  }, []);

  const setMode = useCallback(
    (next: ThemeMode) => {
      setModeState(next);
      saveSettings({ themeMode: next, profile });
    },
    [profile],
  );

  const updateProfile = useCallback(
    (next: UserProfile) => {
      setProfile(next);
      saveSettings({ themeMode: mode, profile: next });
    },
    [mode],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      theme: themes[mode],
      isDark: mode === 'dark',
      setMode,
      profile,
      updateProfile,
    }),
    [mode, profile, setMode, updateProfile],
  );

  if (!ready) {
    return null;
  }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
