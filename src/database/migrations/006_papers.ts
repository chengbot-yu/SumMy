/**
 * migrations/006_papers.ts —— Phase 9.1：试卷存储表（papers + paper_questions）。
 *
 * 产品定位：AI错题整理 + AI自动组卷 + A4打印试卷生成工具。
 * 本迁移只建试卷存储层，不涉及组卷算法/PDF/前端。
 *
 * papers：试卷基本信息。
 * paper_questions：试卷包含的错题（必须保存 snapshot 快照 JSON——
 *   用户生成试卷后即使原错题被修改/删除，历史试卷仍保持原样）。
 *
 * 设计约束：
 *  - 不修改已有表（wrong_questions / image_records / knowledge_profile 等不动）
 *  - subject_id 学科维度隔离（FOREIGN KEY subjects）
 *  - 删除试卷时级联删除 paper_questions（ON DELETE CASCADE）
 *  - config / snapshot 均为 TEXT 存 JSON
 */

import type { SQLiteDatabase } from 'expo-sqlite';

const MIGRATION = `
CREATE TABLE IF NOT EXISTS papers (
  id              TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  subject_id      TEXT NOT NULL,
  question_count  INTEGER DEFAULT 0,
  config          TEXT DEFAULT '{}',   -- 组卷参数 JSON（如 {subject, difficulty, knowledgePoints, questionCount}）
  status          TEXT DEFAULT 'draft',-- draft 草稿 / completed 已生成
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

CREATE TABLE IF NOT EXISTS paper_questions (
  id                TEXT PRIMARY KEY,
  paper_id          TEXT NOT NULL,
  wrong_question_id TEXT NOT NULL,     -- 来源错题 id（保留关联，便于追溯）
  sort_order        INTEGER DEFAULT 0, -- 题号顺序（0 起）
  snapshot          TEXT DEFAULT '{}', -- 题目素材快照 JSON（questionText/options/image/answer/knowledgePoints/difficulty）
  created_at        TEXT NOT NULL,
  FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_papers_subject ON papers(subject_id);
CREATE INDEX IF NOT EXISTS idx_pq_paper ON paper_questions(paper_id);
`;

export async function up(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(MIGRATION);
}
