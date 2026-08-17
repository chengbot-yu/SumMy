/**
 * database/repositories/WrongQuestionRepository.ts —— 错题 CRUD + 六科隔离查询。
 *
 * 所有查询都通过 subject_id 约束保证科目隔离。
 * 不暴露原始 SQL，页面层只走 Repository 接口。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import type { SubjectId } from '../../core/subjects';
import { isSubjectId } from '../../core/subjects';
import { generateUUID } from '../../core/uuid';
import type { WrongQuestionRow } from '../types';

export interface CreateWrongQuestionInput {
  subjectId: SubjectId;
  title?: string;
}

export interface WrongQuestionRecord {
  id: string;
  subjectId: SubjectId;
  title: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

/** 行 → 记录：snake_case → camelCase。 */
function toRecord(row: WrongQuestionRow): WrongQuestionRecord {
  return {
    id: row.id,
    subjectId: row.subject_id as SubjectId,
    title: row.title,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class WrongQuestionRepository {
  constructor(private db: SQLiteDatabase) {}

  /**
   * 创建错题记录。
   * 科目必须是六科之一（应用层 + 数据库层双重校验）。
   */
  async create(input: CreateWrongQuestionInput): Promise<WrongQuestionRecord> {
    if (!isSubjectId(input.subjectId)) {
      throw new Error(`[WrongQuestionRepo] 非法科目: ${input.subjectId}`);
    }

    const id = generateUUID();
    const now = new Date().toISOString();

    await this.db.runAsync(
      `INSERT INTO wrong_questions (id, subject_id, title, status, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?)`,
      id,
      input.subjectId,
      input.title ?? '',
      now,
      now,
    );

    return {
      id,
      subjectId: input.subjectId,
      title: input.title ?? '',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
  }

  /** 按 ID 查询单条错题。 */
  async getById(id: string): Promise<WrongQuestionRecord | null> {
    const row = await this.db.getFirstAsync<WrongQuestionRow>(
      'SELECT * FROM wrong_questions WHERE id = ?',
      id,
    );
    return row ? toRecord(row) : null;
  }

  /**
   * 按科目查询错题列表（六科隔离）。
   * 支持分页。
   */
  async listBySubject(
    subject: SubjectId,
    options?: { limit?: number; offset?: number },
  ): Promise<WrongQuestionRecord[]> {
    if (!isSubjectId(subject)) {
      throw new Error(`[WrongQuestionRepo] 非法科目: ${subject}`);
    }

    const limit = options?.limit ?? 50;
    const offset = options?.offset ?? 0;

    const rows = await this.db.getAllAsync<WrongQuestionRow>(
      `SELECT * FROM wrong_questions
       WHERE subject_id = ?
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      subject,
      limit,
      offset,
    );

    return rows.map(toRecord);
  }

  /** 统计某科错题数量。 */
  async countBySubject(subject: SubjectId): Promise<number> {
    if (!isSubjectId(subject)) {
      throw new Error(`[WrongQuestionRepo] 非法科目: ${subject}`);
    }

    const row = await this.db.getFirstAsync<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM wrong_questions WHERE subject_id = ?',
      subject,
    );
    return row?.cnt ?? 0;
  }

  /** 统计所有科目的错题数量。 */
  async getSubjectCounts(): Promise<Record<string, number>> {
    const rows = await this.db.getAllAsync<{ subject_id: string; cnt: number }>(
      'SELECT subject_id, COUNT(*) as cnt FROM wrong_questions GROUP BY subject_id',
    );

    const counts: Record<string, number> = {};
    for (const row of rows) {
      counts[row.subject_id] = row.cnt;
    }
    return counts;
  }

  /** 更新错题记录（部分字段）。 */
  async update(
    id: string,
    data: { title?: string; status?: string; chapter?: string },
  ): Promise<void> {
    const sets: string[] = [];
    const values: (string | number)[] = [];

    if (data.title !== undefined) {
      sets.push('title = ?');
      values.push(data.title);
    }
    if (data.status !== undefined) {
      sets.push('status = ?');
      values.push(data.status);
    }
    if (data.chapter !== undefined) {
      sets.push('chapter = ?');
      values.push(data.chapter);
    }

    if (sets.length === 0) return;

    sets.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(id);

    await this.db.runAsync(
      `UPDATE wrong_questions SET ${sets.join(', ')} WHERE id = ?`,
      ...values,
    );
  }

  /** 删除错题（级联删除图片记录由 DB 处理）。 */
  async delete(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM wrong_questions WHERE id = ?', id);
  }
}
