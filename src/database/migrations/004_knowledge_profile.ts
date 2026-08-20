/**
 * migrations/004_knowledge_profile.ts —— Phase 6.4：学习画像知识点画像表。
 *
 * 高考全科错题系统的学习画像数据层：
 * 每个 (subject_id, knowledge_point) 唯一一行，聚合记录掌握度相关统计。
 *
 * 设计约束：
 *  - UNIQUE(subject_id, knowledge_point)：同一学科同一知识点只聚合一行
 *  - 不依赖 analysis_result 的结构（画像数据独立存储，兼容旧错题）
 *  - 学科维度由 subject_id 隔离（六科 + 未来扩展）
 */

import type { SQLiteDatabase } from 'expo-sqlite';

const MIGRATION = `
CREATE TABLE IF NOT EXISTS knowledge_profile (
  id              TEXT PRIMARY KEY,
  subject_id      TEXT NOT NULL,
  knowledge_point TEXT NOT NULL,
  category        TEXT DEFAULT '',
  wrong_count     INTEGER DEFAULT 0,
  correct_count   INTEGER DEFAULT 0,
  total_attempts  INTEGER DEFAULT 0,
  mastery         REAL DEFAULT 0.5,
  trend           TEXT DEFAULT 'unknown',
  last_wrong_at   TEXT,
  last_correct_at TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  UNIQUE(subject_id, knowledge_point)
);

CREATE INDEX IF NOT EXISTS idx_kp_subject ON knowledge_profile(subject_id);
CREATE INDEX IF NOT EXISTS idx_kp_mastery ON knowledge_profile(mastery);
`;

export async function up(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(MIGRATION);
}
