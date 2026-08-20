/**
 * database/db.ts —— 数据库初始化 + 迁移调度。
 *
 * 职责：
 *   1. 打开 SQLite 数据库（async）
 *   2. 启用外键约束 + WAL 模式
 *   3. 读取 PRAGMA user_version，按需执行迁移
 *   4. 返回可用的 SQLiteDatabase 实例
 *
 * 使用方式（由 Service 层调用）：
 *   const db = await getDatabase();
 *
 * 迁移策略（禁止删库重建）：
 *   PRAGMA user_version 存储当前版本号。
 *   比较 DB_VERSION（core/version.ts）与 user_version。
 *   按顺序执行 migrations[currentVersion+1 .. DB_VERSION]。
 */

import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { DB_VERSION } from '../core/version';
import { up as migrate_001 } from './migrations/001_initial';
import { up as migrate_002 } from './migrations/002_vision_result';
import { up as migrate_003 } from './migrations/003_favorite';
import { up as migrate_004 } from './migrations/004_knowledge_profile';
import { up as migrate_005 } from './migrations/005_training_attempts';
import { up as migrate_006 } from './migrations/006_papers';

const DB_NAME = 'wrong_questions.db';

/** 已注册的迁移脚本（按版本号升序）。 */
const MIGRATIONS: Record<number, (db: SQLiteDatabase) => Promise<void>> = {
  1: migrate_001,
  2: migrate_002,
  3: migrate_003,
  4: migrate_004,
  5: migrate_005,
  6: migrate_006,
};

let _db: SQLiteDatabase | null = null;

/**
 * 获取数据库实例（懒初始化，全局单例）。
 * 首次调用时打开数据库、执行迁移；后续调用直接返回。
 */
export async function getDatabase(): Promise<SQLiteDatabase> {
  if (_db) return _db;

  const db = await openDatabaseAsync(DB_NAME);

  // 启用外键约束（SQLite 默认关闭）
  await db.execAsync('PRAGMA foreign_keys = ON;');

  // WAL 模式（提升并发读性能）
  await db.execAsync('PRAGMA journal_mode = WAL;');

  // 读取当前迁移版本
  const row = await db.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version;',
  );
  const currentVersion = row?.user_version ?? 0;

  // 按需迁移
  if (currentVersion < DB_VERSION) {
    await db.withTransactionAsync(async () => {
      for (let v = currentVersion + 1; v <= DB_VERSION; v++) {
        const migration = MIGRATIONS[v];
        if (!migration) {
          throw new Error(
            `[db] 缺少迁移脚本 v${v}，当前版本 v${currentVersion}，目标版本 v${DB_VERSION}`,
          );
        }
        await migration(db);
      }
      // 写入新版本号
      await db.execAsync(`PRAGMA user_version = ${DB_VERSION};`);
    });
  }

  _db = db;
  return db;
}

/**
 * 关闭数据库连接（用于测试或 App 退出时清理）。
 */
export async function closeDatabase(): Promise<void> {
  if (_db) {
    await _db.closeAsync();
    _db = null;
  }
}

/**
 * 重置数据库连接（仅用于测试）。
 */
export async function resetDatabase(): Promise<void> {
  await closeDatabase();
}
