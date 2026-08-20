/**
 * migrations/003_favorite.ts —— Phase 5.1：新增 favorite 收藏字段。
 *
 * ALTER TABLE ADD COLUMN：保留旧数据，可重复执行（幂等由 user_version 控制）。
 */

import type { SQLiteDatabase } from 'expo-sqlite';

const MIGRATION = `
ALTER TABLE wrong_questions ADD COLUMN favorite INTEGER DEFAULT 0;
`;

export async function up(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(MIGRATION);
}
