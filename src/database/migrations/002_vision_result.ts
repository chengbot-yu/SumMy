/**
 * migrations/002_vision_result.ts —— Phase 4.2：新增 vision_result 字段。
 *
 * 保存 Vision Model A 的完整结构化 JSON 输出。
 * 不移除现有字段，不重建表。
 */

import type { SQLiteDatabase } from 'expo-sqlite';

const MIGRATION = `
ALTER TABLE wrong_questions ADD COLUMN vision_result TEXT DEFAULT '';
`;

export async function up(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(MIGRATION);
}