/**
 * features/planner/plannerTypes.ts —— 学习计划类型定义（Phase 6.7）。
 *
 * 高考全科学习计划：由 LearningProfile + TrainingPlan 生成 LearningSchedule。
 * 学科无关，不含任何科目专用逻辑。
 */

/** 计划内任务类型（由训练任务映射为简短语义）。 */
export type PlannedTaskType = 'review' | 'similar' | 'challenge';

/** 单个计划任务（含时长与描述）。 */
export interface PlannedTask {
  type: PlannedTaskType;
  duration: number;      // 分钟
  description: string;
}

/** 单科计划目标。 */
export interface ScheduleGoal {
  subjectId: string;
  knowledgePoint: string;
  tasks: PlannedTask[];
}

/** 单日学习计划。 */
export interface LearningSchedule {
  date: string;              // YYYY-MM-DD
  goals: ScheduleGoal[];
  estimatedMinutes: number;
}

/** 周计划（7 天）。 */
export interface WeeklyPlan {
  days: LearningSchedule[];
  startDate: string;
  endDate: string;
}
