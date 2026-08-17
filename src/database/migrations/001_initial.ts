/**
 * migrations/001_initial.ts —— v1 建表脚本。
 *
 * 建立四张核心表 + 科目初始数据。
 * DB_VERSION = 1（首次建表版本，不升版本号）。
 *
 * 设计约束：
 *  - 禁止删库重建；未来修改只能 ALTER TABLE 或加新迁移
 *  - ON DELETE CASCADE：删除错题时级联删除图片记录
 *  - 科目必须和 core/subjects.ts 六科一致
 */

import type { SQLiteDatabase } from 'expo-sqlite';

const TABLES = `
-- 科目配置表（只读，与 core/subjects.ts 一致）
CREATE TABLE IF NOT EXISTS subjects (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL
);

-- 错题主表
CREATE TABLE IF NOT EXISTS wrong_questions (
  id              TEXT PRIMARY KEY,
  subject_id      TEXT NOT NULL,
  title           TEXT DEFAULT '',
  status          TEXT DEFAULT 'pending',

  -- 视觉模型预留（Model A）
  vision_status   TEXT DEFAULT '',
  vision_provider TEXT DEFAULT '',
  vision_model    TEXT DEFAULT '',
  extracted_text  TEXT DEFAULT '',
  ocr_confidence  REAL DEFAULT 0,

  -- AI 分析预留（Model B：通用 LLM，不绑定具体品牌）
  analysis_status   TEXT DEFAULT '',
  analysis_provider TEXT DEFAULT '',
  analysis_model    TEXT DEFAULT '',
  analysis_result   TEXT DEFAULT '',
  knowledge_points  TEXT DEFAULT '[]',
  error_reason      TEXT DEFAULT '',
  difficulty        REAL DEFAULT 0,

  -- 用户数据
  user_answer     TEXT DEFAULT '',
  correct_answer  TEXT DEFAULT '',
  analysis        TEXT DEFAULT '',
  chapter         TEXT DEFAULT '',

  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,

  FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

-- 图片记录表
CREATE TABLE IF NOT EXISTS image_records (
  id              TEXT PRIMARY KEY,
  question_id     TEXT NOT NULL,
  file_path       TEXT NOT NULL,
  original_uri    TEXT DEFAULT '',
  file_hash       TEXT DEFAULT '',
  sort_order      INTEGER DEFAULT 0,
  source          TEXT DEFAULT 'library',
  created_at      TEXT NOT NULL,

  FOREIGN KEY (question_id) REFERENCES wrong_questions(id) ON DELETE CASCADE
);

-- 用户配置 KV 表
CREATE TABLE IF NOT EXISTS app_settings (
  key   TEXT PRIMARY KEY,
  value TEXT DEFAULT ''
);
`;

const INDEXES = `
CREATE INDEX IF NOT EXISTS idx_wq_subject   ON wrong_questions(subject_id);
CREATE INDEX IF NOT EXISTS idx_wq_status    ON wrong_questions(status);
CREATE INDEX IF NOT EXISTS idx_wq_created   ON wrong_questions(created_at);
CREATE INDEX IF NOT EXISTS idx_ir_question  ON image_records(question_id);
`;

const SUBJECTS_SEED = `
INSERT OR IGNORE INTO subjects VALUES ('chinese',   '语文');
INSERT OR IGNORE INTO subjects VALUES ('math',      '数学');
INSERT OR IGNORE INTO subjects VALUES ('foreign',   '外语');
INSERT OR IGNORE INTO subjects VALUES ('politics',  '政治');
INSERT OR IGNORE INTO subjects VALUES ('history',   '历史');
INSERT OR IGNORE INTO subjects VALUES ('geography', '地理');
`;

/**
 * 执行 v1 建表。
 * 由 db.ts 在事务中调用。
 */
export async function up(db: SQLiteDatabase): Promise<void> {
  // 启用外键约束（SQLite 默认关闭）
  await db.execAsync('PRAGMA foreign_keys = ON;');

  // 建表
  for (const stmt of TABLES.split(';').map((s) => s.trim()).filter(Boolean)) {
    await db.execAsync(stmt + ';');
  }

  // 索引
  for (const stmt of INDEXES.split(';').map((s) => s.trim()).filter(Boolean)) {
    await db.execAsync(stmt + ';');
  }

  // 科目初始数据
  for (const stmt of SUBJECTS_SEED.split(';').map((s) => s.trim()).filter(Boolean)) {
    await db.execAsync(stmt + ';');
  }
}
