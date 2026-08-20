/**
 * database/repositories/KnowledgeProfileRepository.ts —— 学习画像知识点 CRUD。
 *
 * Phase 6.4：高考全科错题系统的学习画像数据层。
 * 按 (subject_id, knowledge_point) 聚合，UNIQUE 约束保证同一学科同一知识点只有一行。
 *
 * 能力：
 *   create / getBySubject / getByKnowledgePoint / listWeakPoints / upsert / delete
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import type { KnowledgeProfileRow, MasteryTrend } from '../types';
import { generateUUID } from '../../core/uuid';

export interface KnowledgeProfileRecord {
  id: string;
  subjectId: string;
  knowledgePoint: string;
  category: string;
  wrongCount: number;
  correctCount: number;
  totalAttempts: number;
  mastery: number;
  trend: MasteryTrend;
  lastWrongAt: string | null;
  lastCorrectAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 行 → 记录：snake_case → camelCase。 */
function toRecord(row: KnowledgeProfileRow): KnowledgeProfileRecord {
  return {
    id: row.id,
    subjectId: row.subject_id,
    knowledgePoint: row.knowledge_point,
    category: row.category,
    wrongCount: row.wrong_count,
    correctCount: row.correct_count,
    totalAttempts: row.total_attempts,
    mastery: row.mastery,
    trend: row.trend,
    lastWrongAt: row.last_wrong_at,
    lastCorrectAt: row.last_correct_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** 创建输入（upsert 时使用）。 */
export interface UpsertKnowledgeProfileInput {
  subjectId: string;
  knowledgePoint: string;
  category?: string;
  wrongCount?: number;
  correctCount?: number;
  totalAttempts?: number;
  mastery?: number;
  trend?: MasteryTrend;
  lastWrongAt?: string | null;
  lastCorrectAt?: string | null;
}

export class KnowledgeProfileRepository {
  constructor(private db: SQLiteDatabase) {}

  /** 创建画像行（UNIQUE 冲突时抛错，业务层用 upsert）。 */
  async create(input: UpsertKnowledgeProfileInput): Promise<KnowledgeProfileRecord> {
    const id = generateUUID();
    const now = new Date().toISOString();

    await this.db.runAsync(
      `INSERT INTO knowledge_profile (
         id, subject_id, knowledge_point, category,
         wrong_count, correct_count, total_attempts, mastery, trend,
         last_wrong_at, last_correct_at, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.subjectId,
      input.knowledgePoint,
      input.category ?? '',
      input.wrongCount ?? 0,
      input.correctCount ?? 0,
      input.totalAttempts ?? 0,
      input.mastery ?? 0.5,
      input.trend ?? 'unknown',
      input.lastWrongAt ?? null,
      input.lastCorrectAt ?? null,
      now,
      now,
    );

    return {
      id,
      subjectId: input.subjectId,
      knowledgePoint: input.knowledgePoint,
      category: input.category ?? '',
      wrongCount: input.wrongCount ?? 0,
      correctCount: input.correctCount ?? 0,
      totalAttempts: input.totalAttempts ?? 0,
      mastery: input.mastery ?? 0.5,
      trend: input.trend ?? 'unknown',
      lastWrongAt: input.lastWrongAt ?? null,
      lastCorrectAt: input.lastCorrectAt ?? null,
      createdAt: now,
      updatedAt: now,
    };
  }

  /** 按科目查询画像行（学科隔离）。 */
  async getBySubject(subjectId: string): Promise<KnowledgeProfileRecord[]> {
    const rows = await this.db.getAllAsync<KnowledgeProfileRow>(
      `SELECT * FROM knowledge_profile
       WHERE subject_id = ?
       ORDER BY mastery ASC, wrong_count DESC`,
      subjectId,
    );
    return rows.map(toRecord);
  }

  /** 按学科 + 知识点查询单行。 */
  async getByKnowledgePoint(
    subjectId: string,
    knowledgePoint: string,
  ): Promise<KnowledgeProfileRecord | null> {
    const row = await this.db.getFirstAsync<KnowledgeProfileRow>(
      `SELECT * FROM knowledge_profile
       WHERE subject_id = ? AND knowledge_point = ?`,
      subjectId,
      knowledgePoint,
    );
    return row ? toRecord(row) : null;
  }

  /**
   * 查询薄弱知识点（掌握度低于阈值的）。
   * 按 mastery 升序（最弱在前），可用于自适应训练推荐。
   */
  async listWeakPoints(
    subjectId: string,
    options?: { masteryBelow?: number; limit?: number },
  ): Promise<KnowledgeProfileRecord[]> {
    const threshold = options?.masteryBelow ?? 0.5;
    const limit = options?.limit ?? 20;

    const rows = await this.db.getAllAsync<KnowledgeProfileRow>(
      `SELECT * FROM knowledge_profile
       WHERE subject_id = ? AND mastery < ?
       ORDER BY mastery ASC, wrong_count DESC
       LIMIT ?`,
      subjectId,
      threshold,
      limit,
    );
    return rows.map(toRecord);
  }

  /**
   * 插入或更新（UNIQUE(subject_id, knowledge_point) 冲突时更新）。
   * 增量更新：只覆盖传入的字段，未传字段保留原值。
   */
  async upsert(input: UpsertKnowledgeProfileInput): Promise<KnowledgeProfileRecord> {
    const existing = await this.getByKnowledgePoint(input.subjectId, input.knowledgePoint);

    if (existing) {
      const next: KnowledgeProfileRecord = {
        ...existing,
        category: input.category ?? existing.category,
        wrongCount: input.wrongCount ?? existing.wrongCount,
        correctCount: input.correctCount ?? existing.correctCount,
        totalAttempts: input.totalAttempts ?? existing.totalAttempts,
        mastery: input.mastery ?? existing.mastery,
        trend: input.trend ?? existing.trend,
        lastWrongAt: input.lastWrongAt !== undefined ? input.lastWrongAt : existing.lastWrongAt,
        lastCorrectAt: input.lastCorrectAt !== undefined ? input.lastCorrectAt : existing.lastCorrectAt,
        updatedAt: new Date().toISOString(),
      };

      await this.db.runAsync(
        `UPDATE knowledge_profile SET
           category = ?, wrong_count = ?, correct_count = ?,
           total_attempts = ?, mastery = ?, trend = ?,
           last_wrong_at = ?, last_correct_at = ?, updated_at = ?
         WHERE id = ?`,
        next.category,
        next.wrongCount,
        next.correctCount,
        next.totalAttempts,
        next.mastery,
        next.trend,
        next.lastWrongAt,
        next.lastCorrectAt,
        next.updatedAt,
        next.id,
      );
      return next;
    }

    return this.create(input);
  }

  /** 删除画像行。 */
  async delete(subjectId: string, knowledgePoint: string): Promise<void> {
    await this.db.runAsync(
      'DELETE FROM knowledge_profile WHERE subject_id = ? AND knowledge_point = ?',
      subjectId,
      knowledgePoint,
    );
  }
}
