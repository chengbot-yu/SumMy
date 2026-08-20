/**
 * database/repositories/TrainingAttemptRepository.ts —— 训练作答记录 CRUD（Phase 7.3）。
 *
 * training_attempts 表：记录每次类似题训练的作答结果，
 * 供掌握度计算扩展使用（训练正确/错误影响 mastery，权重 0.5）。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import type { TrainingAttemptRow } from '../types';
import { generateUUID } from '../../core/uuid';

export interface TrainingAttemptRecord {
  id: string;
  subjectId: string;
  knowledgePoint: string;
  questionId: string;
  isCorrect: boolean;
  difficulty: number;
  createdAt: string;
}

/** 行 → 记录。 */
function toRecord(row: TrainingAttemptRow): TrainingAttemptRecord {
  return {
    id: row.id,
    subjectId: row.subject_id,
    knowledgePoint: row.knowledge_point,
    questionId: row.question_id,
    isCorrect: row.is_correct === 1,
    difficulty: row.difficulty,
    createdAt: row.created_at,
  };
}

export interface CreateTrainingAttemptInput {
  subjectId: string;
  knowledgePoint: string;
  questionId?: string;
  isCorrect: boolean;
  difficulty?: number;
}

export class TrainingAttemptRepository {
  constructor(private db: SQLiteDatabase) {}

  /** 创建训练记录。 */
  async create(input: CreateTrainingAttemptInput): Promise<TrainingAttemptRecord> {
    const id = generateUUID();
    const now = new Date().toISOString();

    await this.db.runAsync(
      `INSERT INTO training_attempts (id, subject_id, knowledge_point, question_id, is_correct, difficulty, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.subjectId,
      input.knowledgePoint,
      input.questionId ?? '',
      input.isCorrect ? 1 : 0,
      input.difficulty ?? 0.5,
      now,
    );

    return {
      id,
      subjectId: input.subjectId,
      knowledgePoint: input.knowledgePoint,
      questionId: input.questionId ?? '',
      isCorrect: input.isCorrect,
      difficulty: input.difficulty ?? 0.5,
      createdAt: now,
    };
  }

  /** 按知识点查询训练记录（时间升序，供掌握度计算）。 */
  async listByKnowledgePoint(subjectId: string, knowledgePoint: string): Promise<TrainingAttemptRecord[]> {
    const rows = await this.db.getAllAsync<TrainingAttemptRow>(
      `SELECT * FROM training_attempts
       WHERE subject_id = ? AND knowledge_point = ?
       ORDER BY created_at ASC`,
      subjectId,
      knowledgePoint,
    );
    return rows.map(toRecord);
  }

  /** 按科目查询训练记录（时间升序）。 */
  async listBySubject(subjectId: string): Promise<TrainingAttemptRecord[]> {
    const rows = await this.db.getAllAsync<TrainingAttemptRow>(
      `SELECT * FROM training_attempts
       WHERE subject_id = ?
       ORDER BY created_at ASC`,
      subjectId,
    );
    return rows.map(toRecord);
  }

  /** 查询某知识点最近 N 条训练记录。 */
  async listRecentByKnowledgePoint(
    subjectId: string,
    knowledgePoint: string,
    limit: number,
  ): Promise<TrainingAttemptRecord[]> {
    const rows = await this.db.getAllAsync<TrainingAttemptRow>(
      `SELECT * FROM training_attempts
       WHERE subject_id = ? AND knowledge_point = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      subjectId,
      knowledgePoint,
      limit,
    );
    return rows.map(toRecord);
  }
}
