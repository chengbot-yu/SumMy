/**
 * database/repositories/SettingsRepository.ts —— 用户配置 KV 存取。
 *
 * 简单的 key-value 存储，用于保存：
 *   - deepseek_api_key（预留，Phase 3 不实现安全存储）
 *   - vision_api_key（预留）
 *   - vision_provider（预留）
 *   - deepseek_provider（预留）
 *   - 用户偏好设置
 */

import type { SQLiteDatabase } from 'expo-sqlite';

export class SettingsRepository {
  constructor(private db: SQLiteDatabase) {}

  /** 获取配置值。不存在返回 null。 */
  async get(key: string): Promise<string | null> {
    const row = await this.db.getFirstAsync<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = ?',
      key,
    );
    return row?.value ?? null;
  }

  /** 设置配置值（存在则更新，不存在则插入）。 */
  async set(key: string, value: string): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`,
      key,
      value,
    );
  }

  /** 删除配置。 */
  async remove(key: string): Promise<void> {
    await this.db.runAsync('DELETE FROM app_settings WHERE key = ?', key);
  }

  /** 获取所有配置（调试/备份用）。 */
  async getAll(): Promise<Record<string, string>> {
    const rows = await this.db.getAllAsync<{ key: string; value: string }>(
      'SELECT key, value FROM app_settings',
    );
    const result: Record<string, string> = {};
    for (const row of rows) {
      result[row.key] = row.value;
    }
    return result;
  }
}
