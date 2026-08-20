/**
 * features/training/trainingTypes.ts —— 自适应训练类型定义（Phase 6.6）。
 *
 * 高考全科错题系统的自适应训练：根据学习画像自动推荐"下一步练什么"。
 * 学科无关，不含任何科目专用逻辑。
 */

/** 训练任务类型。 */
export type TrainingTaskType =
  | 'review_wrong_question' // 复习错题（基础薄弱，重新理解）
  | 'similar_question'      // 相似题练习（迁移能力）
  | 'challenge_question';   // 挑战题（巩固提高）

/** 训练优先级。 */
export type TrainingPriority = 'high' | 'medium' | 'low';

/** 单个训练任务。 */
export interface TrainingTask {
  type: TrainingTaskType;
  knowledgePoint: string;
  count: number;
}

/** 单科训练计划。 */
export interface SubjectTrainingPlan {
  subjectId: string;
  priority: TrainingPriority;
  reason: string;
  tasks: TrainingTask[];
}

/** 全科训练计划。 */
export interface TrainingPlan {
  subjects: SubjectTrainingPlan[];
  generatedAt: string;
}

/** 知识点推荐结果（engine 输出，含排序分数）。 */
export interface TrainingRecommendation {
  subjectId: string;
  knowledgePoint: string;
  category: string;
  mastery: number;
  wrongCount: number;
  totalAttempts: number;
  /** 综合薄弱评分（越高越优先训练）。 */
  weakScore: number;
  /** 训练类型。 */
  taskType: TrainingTaskType;
  /** 推荐理由（人读）。 */
  reason: string;
}
