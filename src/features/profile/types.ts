/**
 * features/profile/types.ts —— 学习画像服务类型定义（Phase 6.5）。
 *
 * 高考全科错题系统的学习画像：按 (subjectId, knowledgePoint) 聚合的掌握度模型。
 * 不含任何学科专用逻辑。
 */

import type { MasteryTrend } from '../../database/types';

/** 从错题提取出的单个知识点（知识抽取器输出）。 */
export interface ExtractedKnowledgePoint {
  subjectId: string;
  knowledgePoint: string;
  category: string;
  confidence: number;
  questionId: string;
  difficulty: number;
  createdAt: string;
}

/** 单次作答记录（掌握度计算输入）。 */
export interface KnowledgeAttempt {
  isCorrect: boolean;
  difficulty: number;
  createdAt: string;
  /** 权重（可选）：错题=1.0，训练题=0.5（Phase 7.3）。缺省 1.0。 */
  weight?: number;
}

/** 掌握度计算结果（掌握度计算器输出）。 */
export interface MasteryResult {
  mastery: number;
  trend: MasteryTrend;
}

/** 单科画像。 */
export interface SubjectProfile {
  subjectId: string;
  mastery: number;
  weakPoints: Array<{
    knowledgePoint: string;
    mastery: number;
    wrongCount: number;
  }>;
}

/** 全科学习画像。 */
export interface LearningProfile {
  subjects: SubjectProfile[];
  updatedAt: string;
}
