/**
 * src/theme/storage.ts
 * 使用 expo-file-system 持久化主题与用户资料。
 * 不修改业务数据库。
 */

import { File, Paths } from 'expo-file-system';
import type { ThemeMode } from './theme';

export interface UserProfile {
  nickname: string;
  avatarUri?: string;
}

export interface AppSettings {
  themeMode: ThemeMode;
  profile: UserProfile;
}

const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'light',
  profile: {
    nickname: 'SumMy 用户',
  },
};

function settingsFile(): File {
  return new File(Paths.document, 'summy-app-settings.json');
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const file = settingsFile();
    if (!file.exists) {
      return { ...DEFAULT_SETTINGS, profile: { ...DEFAULT_SETTINGS.profile } };
    }
    const raw = await file.text();
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      themeMode: parsed.themeMode === 'dark' ? 'dark' : 'light',
      profile: {
        nickname: parsed.profile?.nickname || DEFAULT_SETTINGS.profile.nickname,
        avatarUri: parsed.profile?.avatarUri,
      },
    };
  } catch {
    return { ...DEFAULT_SETTINGS, profile: { ...DEFAULT_SETTINGS.profile } };
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    const file = settingsFile();
    if (!file.exists) {
      file.create({ intermediates: true });
    }
    file.write(JSON.stringify(settings));
  } catch {
    // 持久化失败不阻塞 UI
  }
}
