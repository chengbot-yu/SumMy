/**
 * features/planner/plannerEngine.ts —— 学习计划生成引擎（Phase 6.7）。
 *
 * 纯函数：
 *   buildDailySchedule(trainingPlan, date) → LearningSchedule
 *   buildWeeklyPlan(trainingPlan, startDate) → WeeklyPlan
 *
 * 每日规则：
 *   - 默认总时长 60 分钟
 *   - 按 priority 分配：high 50% / medium 30% / low 20%
 *   - 每个训练任务映射为计划任务（duration/description 固定）
 *
 * 周规则：
 *   - 不连续重复同一知识点超过 2 天
 *   - 薄弱知识点优先安排（前 2 天安排 high 优先科目）
 *   - 强知识点低频复习（后段安排 challenge）
 *
 * 学科无关：全部科目统一处理。
 */

import type { TrainingPlan, SubjectTrainingPlan, TrainingPriority } from '../training/trainingTypes';
import type { LearningSchedule, PlannedTask, PlannedTaskType, ScheduleGoal, WeeklyPlan } from './plannerTypes';
import {
  DAILY_BUDGET_MINUTES,
  PRIORITY_WEIGHTS,
  TASK_DURATION,
  TASK_DESCRIPTION,
  WEEK_PLAN_DAYS,
  MAX_CONSECUTIVE_DAYS,
  MAX_TASKS_PER_GOAL,
} from './plannerConstants';

/** 训练任务类型 → 计划任务类型。 */
function toPlannedType(type: TrainingPlan['subjects'][number]['tasks'][number]['type']): PlannedTaskType {
  switch (type) {
    case 'review_wrong_question': return 'review';
    case 'similar_question': return 'similar';
    case 'challenge_question': return 'challenge';
  }
}

/** 生成单个计划任务。 */
function buildPlannedTask(
  type: TrainingPlan['subjects'][number]['tasks'][number]['type'],
): PlannedTask {
  return {
    type: toPlannedType(type),
    duration: TASK_DURATION[type],
    description: TASK_DESCRIPTION[type],
  };
}

/** 按优先级分配每日总时长（分钟）。同优先级均分该档预算。 */
function allocateBudget(subjects: SubjectTrainingPlan[]): Map<string, number> {
  const allocation = new Map<string, number>();
  const byPriority = new Map<TrainingPriority, SubjectTrainingPlan[]>();
  for (const s of subjects) {
    const list = byPriority.get(s.priority) ?? [];
    list.push(s);
    byPriority.set(s.priority, list);
  }

  for (const [priority, list] of byPriority) {
    const budget = DAILY_BUDGET_MINUTES * PRIORITY_WEIGHTS[priority];
    const perSubject = Math.floor(budget / list.length);
    for (const s of list) {
      allocation.set(s.subjectId, perSubject);
    }
  }
  return allocation;
}

/**
 * 生成单日学习计划（纯函数）。
 * @param trainingPlan 训练计划（已含科目优先级与任务）
 * @param date 日期 YYYY-MM-DD
 */
export function buildDailySchedule(trainingPlan: TrainingPlan, date: string): LearningSchedule {
  const allocation = allocateBudget(trainingPlan.subjects);

  const goals: ScheduleGoal[] = [];
  let estimatedMinutes = 0;

  for (const subject of trainingPlan.subjects) {
    const budget = allocation.get(subject.subjectId) ?? 0;
    if (budget <= 0 || subject.tasks.length === 0) continue;

    const tasks: PlannedTask[] = [];
    let used = 0;
    for (const t of subject.tasks.slice(0, MAX_TASKS_PER_GOAL)) {
      const planned = buildPlannedTask(t.type);
      const remaining = budget - used;
      if (remaining <= 0) break;
      // 时长截断到预算剩余（预算不足时仍安排任务，时长按剩余分钟计）
      const duration = Math.min(planned.duration, remaining);
      tasks.push({ ...planned, duration });
      used += duration;
    }
    if (tasks.length === 0) continue;

    goals.push({
      subjectId: subject.subjectId,
      knowledgePoint: subject.tasks[0].knowledgePoint,
      tasks,
    });
    estimatedMinutes += used;
  }

  return { date, goals, estimatedMinutes };
}

/**
 * 生成周计划（纯函数）：连续 7 天。
 * 约束：同一知识点不连续安排超过 MAX_CONSECUTIVE_DAYS 天。
 * 策略：前 2 天按 trainingPlan 原始顺序（薄弱优先，high 排前）；
 *       后续天轮转科目，避开连续超限的知识点。
 */
export function buildWeeklyPlan(trainingPlan: TrainingPlan, startDate: string): WeeklyPlan {
  const days: LearningSchedule[] = [];
  const consecutive = new Map<string, number>();
  const start = new Date(startDate + 'T00:00:00');

  /** 本地日期 → YYYY-MM-DD（避免 toISOString 时区偏移）。 */
  function fmt(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  for (let i = 0; i < WEEK_PLAN_DAYS; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const dateStr = fmt(d);

    // 候选科目：按优先级排序（high 优先），避开连续超限的知识点
    const priorityRank: Record<TrainingPriority, number> = { high: 0, medium: 1, low: 2 };
    const candidates = [...trainingPlan.subjects].sort(
      (a, b) => priorityRank[a.priority] - priorityRank[b.priority],
    );

    // 每日只取一个主要科目 + 轮转（前 2 天全取，后续每天取 1-2 科）
    const selected: SubjectTrainingPlan[] = [];
    for (const s of candidates) {
      const kp = s.tasks[0]?.knowledgePoint ?? '';
      const used = consecutive.get(kp) ?? 0;
      if (used >= MAX_CONSECUTIVE_DAYS) continue; // 已连续安排 2 天，跳过
      selected.push(s);
      if (selected.length >= (i < 2 ? 2 : 1)) break;
    }

    const schedule = buildDailySchedule({ subjects: selected, generatedAt: trainingPlan.generatedAt }, dateStr);
    days.push(schedule);

    // 更新连续天数
    for (const s of selected) {
      const kp = s.tasks[0]?.knowledgePoint ?? '';
      const key = kp || s.subjectId;
      // 本日是否真的安排了该科目
      const scheduled = schedule.goals.some((g) => g.subjectId === s.subjectId);
      consecutive.set(key, scheduled ? (consecutive.get(key) ?? 0) + 1 : 0);
    }
  }

  const end = new Date(start);
  end.setDate(end.getDate() + WEEK_PLAN_DAYS - 1);

  return {
    days,
    startDate,
    endDate: fmt(end),
  };
}
