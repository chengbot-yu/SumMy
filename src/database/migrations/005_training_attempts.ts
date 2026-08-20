/**
 * migrations/005_training_attempts.ts —— Phase 7.3：训练作答记录表。
 *
 * 训练闭环数据层：记录每次类似题训练的作答结果，
 * 用于扩展掌握度计算（训练正确/错误影响 mastery）。
 *
 * 设计约束：
 *  - 不修改已有表（wrong_questions / knowledge_profile 不动）
 *  - subject_id 学科维度隔离
 *  - created_at 支持时间序列统计
 */

import type { SQLiteDatabase } from 'expo-sqlite';

const MIGRATION = `
CREATE TABLE IF NOT EXISTS training_attempts (
  id              TEXT PRIMARY KEY,
  subject_id      TEXT NOT NULL,
  knowledge_point TEXT NOT NULL,
  question_id     TEXT DEFAULT '',
  is_correct      INTEGER NOT NULL DEFAULT 0,
  difficulty      REAL DEFAULT 0.5,
  created_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ta_subject ON training_attempts(subject_id);
CREATE INDEX IF NOT EXISTS idx_ta_kp ON training_attempts(knowledge_point);
`;

export async function up(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(MIGRATION);
}
