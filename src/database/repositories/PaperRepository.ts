/**
 * database/repositories/PaperRepository.ts —— 试卷 Repository（Phase 9.2）。
 *
 * 负责 papers 表操作（试卷基本信息）。
 * 使用现有 expo-sqlite 访问方式，不引入 ORM。
 * config 为 JSON 文本列，读取时安全解析。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import type { SubjectId } from '../../core/subjects';
import { isSubjectId } from '../../core/subjects';
import { generateUUID } from '../../core/uuid';
import type { PaperRow, PaperStatus } from '../types';

export interface CreatePaperInput {
  title: string;
  subjectId: SubjectId;
  /** 组卷参数（如 {subject, difficulty, knowledgePoints, questionCount}）。 */
  config?: Record<string, unknown>;
  status?: PaperStatus;
}

export interface PaperRecord {
  id: string;
  title: string;
  subjectId: SubjectId;
  questionCount: number;
  config: Record<string, unknown>;
  status: PaperStatus;
  createdAt: string;
  updatedAt: string;
}

/** 安全解析 JSON：非法/缺失返回默认空对象（不 crash）。 */
function safeParseConfig(raw: string): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function toRecord(row: PaperRow): PaperRecord {
  return {
    id: row.id,
    title: row.title,
    subjectId: row.subject_id as SubjectId,
    questionCount: row.question_count,
    config: safeParseConfig(row.config),
    status: row.status === 'completed' ? 'completed' : 'draft',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PaperRepository {
  constructor(private db: SQLiteDatabase) {}

  /** 创建试卷。 */
  async createPaper(input: CreatePaperInput): Promise<PaperRecord> {
    if (!isSubjectId(input.subjectId)) {
      throw new Error(`[PaperRepo] 非法科目: ${input.subjectId}`);
    }

    const id = generateUUID();
    const now = new Date().toISOString();
    const config = JSON.stringify(input.config ?? {});
    const status: PaperStatus = input.status ?? 'draft';

    await this.db.runAsync(
      `INSERT INTO papers (id, title, subject_id, question_count, config, status, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, ?, ?, ?)`,
      id,
      input.title,
      input.subjectId,
      config,
      status,
      now,
      now,
    );

    return {
      id,
      title: input.title,
      subjectId: input.subjectId,
      questionCount: 0,
      config: input.config ?? {},
      status,
      createdAt: now,
      updatedAt: now,
    };
  }

  /** 按 ID 读取试卷（不存在返回 null）。 */
  async getPaperById(id: string): Promise<PaperRecord | null> {
    const row = await this.db.getFirstAsync<PaperRow>(
      'SELECT * FROM papers WHERE id = ?',
      id,
    );
    return row ? toRecord(row) : null;
  }

  /** 试卷列表（按创建时间倒序）。 */
  async listPapers(): Promise<PaperRecord[]> {
    const rows = await this.db.getAllAsync<PaperRow>(
      'SELECT * FROM papers ORDER BY created_at DESC',
    );
    return rows.map(toRecord);
  }

  /** 删除试卷（paper_questions 由 ON DELETE CASCADE 级联删除）。 */
  async deletePaper(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM papers WHERE id = ?', id);
  }

  /** 更新试卷题目数量。 */
  async updateQuestionCount(id: string, count: number): Promise<void> {
    await this.db.runAsync('UPDATE papers SET question_count = ?, updated_at = ? WHERE id = ?', count, new Date().toISOString(), id);
  }

  /** 本地搜索：试卷标题。 */
  async search(keyword: string): Promise<PaperRecord[]> {
    const rows = await this.db.getAllAsync<PaperRow>(
      'SELECT * FROM papers WHERE title LIKE ? ORDER BY updated_at DESC LIMIT 20',
      `%${keyword}%`,
    );
    return rows.map(toRecord);
  }
}
