/**
 * features/training/trainingService.ts —— 自适应训练服务（Phase 6.6）。
 *
 * 流程：
 *   knowledge_profile（各科完整画像）
 *     ↓ 按科目分组
 *     ↓ recommendationEngine.recommendKnowledgePoints（weakScore 排序）
 *     ↓ 组装 TrainingPlan（科目优先级 + 训练任务）
 *
 * DeepSeek 连接：generateSimilarQuestion 只定义接口，不调用模型（Phase 6.6 不做实现）。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import { SUBJECTS } from '../../core/subjects';
import { KnowledgeProfileRepository } from '../../database/repositories/KnowledgeProfileRepository';
import { recommendKnowledgePoints } from './recommendationEngine';
import {
  DEFAULT_TASK_COUNT,
  REVIEW_WRONG_COUNT,
  MAX_KNOWLEDGE_POINTS_PER_SUBJECT,
  MAX_SUBJECTS_IN_PLAN,
} from './trainingConstants';
import type {
  SubjectTrainingPlan,
  TrainingPlan,
  TrainingPriority,
  TrainingRecommendation,
  TrainingTask,
} from './trainingTypes';

/** 由知识点推荐生成训练任务。 */
function buildTasks(rec: TrainingRecommendation): TrainingTask[] {
  if (rec.taskType === 'review_wrong_question') {
    return [
      { type: 'review_wrong_question', knowledgePoint: rec.knowledgePoint, count: REVIEW_WRONG_COUNT },
      { type: 'similar_question', knowledgePoint: rec.knowledgePoint, count: DEFAULT_TASK_COUNT },
    ];
  }
  return [
    { type: rec.taskType, knowledgePoint: rec.knowledgePoint, count: DEFAULT_TASK_COUNT },
  ];
}

/** 由 weakScore 映射优先级。 */
function priorityOf(rec: TrainingRecommendation): TrainingPriority {
  if (rec.weakScore >= 0.6) return 'high';
  if (rec.weakScore >= 0.4) return 'medium';
  return 'low';
}

/** 汇总单科任务（去重合并同类任务）。 */
function mergeTasks(tasks: TrainingTask[]): TrainingTask[] {
  const map = new Map<string, TrainingTask>();
  for (const t of tasks) {
    const key = `${t.type}::${t.knowledgePoint}`;
    const existing = map.get(key);
    if (existing) {
      existing.count = Math.max(existing.count, t.count);
    } else {
      map.set(key, { ...t });
    }
  }
  return Array.from(map.values());
}

/**
 * 生成全科自适应训练计划。
 * @param db 数据库实例
 * @param options 可选：每科最多知识点数 / 计划内最多科目数
 */
export async function generateTrainingPlan(
  db: SQLiteDatabase,
  options?: { maxKnowledgePoints?: number; maxSubjects?: number },
): Promise<TrainingPlan> {
  const maxKp = options?.maxKnowledgePoints ?? MAX_KNOWLEDGE_POINTS_PER_SUBJECT;
  const maxSubjects = options?.maxSubjects ?? MAX_SUBJECTS_IN_PLAN;

  const kpRepo = new KnowledgeProfileRepository(db);

  // 按科目收集推荐
  const subjectPlans: SubjectTrainingPlan[] = [];
  for (const subject of SUBJECTS) {
    const records = await kpRepo.getBySubject(subject.id);
    if (records.length === 0) continue;

    const recommendations = recommendKnowledgePoints(records, maxKp);
    if (recommendations.length === 0) continue;

    const tasks = mergeTasks(recommendations.flatMap(buildTasks));
    const top = recommendations[0];

    subjectPlans.push({
      subjectId: subject.id,
      priority: priorityOf(top),
      reason: top.reason,
      tasks,
    });
  }

  // 按优先级排序（high > medium > low），截断
  const priorityRank: Record<TrainingPriority, number> = { high: 0, medium: 1, low: 2 };
  subjectPlans.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  return {
    subjects: subjectPlans.slice(0, maxSubjects),
    generatedAt: new Date().toISOString(),
  };
}

// ── DeepSeek 连接接口设计（Phase 6.6 仅定义，不实现） ─────────────

/** 生成相似题的输入。 */
export interface GenerateQuestionInput {
  subject: string;
  knowledgePoint: string;
  difficulty?: number;
}

/** 生成题目的输出（未来由 DeepSeek 填充）。 */
export interface GeneratedQuestion {
  subject: string;
  knowledgePoint: string;
  questionText: string;
  options?: Array<{ label: string; text: string }>;
  answer?: string;
  explanation?: string;
  difficulty: number;
}

/**
 * 生成相似题（接口预留，未连接模型）。
 * Phase 6.6 不调用 DeepSeek；调用会抛出明确错误，避免误用。
 */
export async function generateSimilarQuestion(
  _input: GenerateQuestionInput,
): Promise<GeneratedQuestion> {
  throw new Error(
    '[training] generateSimilarQuestion 未实现：Phase 6.6 仅定义接口，DeepSeek 连接将在后续阶段接入',
  );
}
