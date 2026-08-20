/**
 * features/training/question/QuestionService.ts —— 训练答题服务（Phase 7.3）。
 *
 * 职责：
 *   - 调用后端 AI 类似题生成（generateQuestion）
 *   - 保存训练作答记录（TrainingAttemptRepository）
 *
 * 数据流：UI → QuestionService.generate → 后端 /api/ai/question → DeepSeek → 题目
 *         UI → QuestionService.record → training_attempts 表
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import { generateQuestion as apiGenerateQuestion } from '../../../api/ai';
import { TrainingAttemptRepository } from '../../../database/repositories/TrainingAttemptRepository';

/** 生成类似题。 */
export async function generateTrainingQuestion(input: {
  subjectId: string;
  knowledgePoint: string;
  difficulty?: number;
  sourceQuestion?: string;
  errorReason?: string;
}) {
  try {
    return await apiGenerateQuestion(input);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '网络连接失败';
    return {
      success: false as const,
      error: { code: 'NETWORK_ERROR', message: `无法连接到服务器: ${msg}` },
    };
  }
}

/** 记录训练作答结果（写 training_attempts）。 */
export async function recordTrainingAttempt(
  db: SQLiteDatabase,
  input: {
    subjectId: string;
    knowledgePoint: string;
    questionId?: string;
    isCorrect: boolean;
    difficulty?: number;
  },
) {
  const repo = new TrainingAttemptRepository(db);
  return repo.create({
    subjectId: input.subjectId,
    knowledgePoint: input.knowledgePoint,
    questionId: input.questionId,
    isCorrect: input.isCorrect,
    difficulty: input.difficulty,
  });
}
