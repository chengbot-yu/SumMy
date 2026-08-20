/**
 * features/planner/plannerService.ts —— 学习计划服务（Phase 6.7）。
 *
 * 流程：
 *   knowledge_profile → TrainingPlan（复用 Phase 6.6 generateTrainingPlan）
 *     ↓ plannerEngine.buildDailySchedule / buildWeeklyPlan
 *     ↓ LearningSchedule / WeeklyPlan
 *
 * AI 接口预留：generateAIStudyAdvice 只定义，不调用模型（Phase 6.7 不接入 DeepSeek）。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import { generateTrainingPlan } from '../training/trainingService';
import { buildDailySchedule, buildWeeklyPlan } from './plannerEngine';
import { WEEK_PLAN_DAYS } from './plannerConstants';
import type { LearningSchedule, WeeklyPlan } from './plannerTypes';

/**
 * 生成今日学习计划。
 * @param db 数据库实例
 * @param date 日期 YYYY-MM-DD（缺省今天）
 */
export async function generateDailyPlan(
  db: SQLiteDatabase,
  date?: string,
): Promise<LearningSchedule> {
  const trainingPlan = await generateTrainingPlan(db);
  const dateStr = date ?? new Date().toISOString().slice(0, 10);
  return buildDailySchedule(trainingPlan, dateStr);
}

/**
 * 生成周计划（7 天）。
 * @param db 数据库实例
 * @param startDate 起始日期 YYYY-MM-DD（缺省今天）
 */
export async function generateWeeklyPlan(
  db: SQLiteDatabase,
  startDate?: string,
): Promise<WeeklyPlan> {
  const trainingPlan = await generateTrainingPlan(db);
  const start = startDate ?? new Date().toISOString().slice(0, 10);
  return buildWeeklyPlan(trainingPlan, start);
}

/**
 * AI 学习建议（接口预留，未连接模型）。
 * 未来：根据 LearningSchedule 由 DeepSeek 生成"为什么这样安排"的解释。
 * Phase 6.7 返回内置模板，调用不会抛错（区别于未实现接口）。
 */
export async function generateAIStudyAdvice(schedule: LearningSchedule): Promise<string> {
  const subjects = schedule.goals.map((g) => g.subjectId).join('、') || '暂无科目';
  const minutes = schedule.estimatedMinutes;
  return (
    `今日学习计划共 ${schedule.goals.length} 个目标，预计 ${minutes} 分钟。` +
    `涉及科目：${subjects}。` +
    `安排基于学习画像：优先处理掌握度较低的知识点，通过错题复习与同类题训练巩固理解。` +
    `（AI 深度解释将在后续版本接入模型生成。）`
  );
}

/** 便捷方法：生成未来 N 天计划。 */
export async function generatePlansForNextDays(
  db: SQLiteDatabase,
  days: number = WEEK_PLAN_DAYS,
): Promise<LearningSchedule[]> {
  const startDate = new Date().toISOString().slice(0, 10);
  const weekly = await generateWeeklyPlan(db, startDate);
  return weekly.days.slice(0, days);
}
