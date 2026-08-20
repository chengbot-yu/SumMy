/**
 * features/profile/masteryCalculator.ts —— 掌握度计算器（Phase 6.5）。
 *
 * 纯函数，学科无关。基于知识点历史作答记录计算掌握度 0-1 与趋势。
 *
 * 算法（Phase 6.3 设计）：
 *   rawMastery = correctRate*0.5 + recentPerformance*0.3 + forgettingCurve*0.2
 *   mastery = clamp(rawMastery * difficultyAdjust * repeatPenalty, 0.05, 0.98)
 *
 * 禁止简单"错一次=扣分"。
 */

import type { KnowledgeAttempt, MasteryResult } from './types';
import {
  MASTERY_WEIGHTS,
  FORGETTING_HALF_LIFE_DAYS,
  RECENT_WINDOW,
  DIFFICULTY_ADJUST_STRENGTH,
  REPEAT_PENALTY_BASE,
  MASTERY_MIN,
  MASTERY_MAX,
  TREND_STRONG,
  TREND_MEDIUM,
} from './constants';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 取作答权重（缺省 1.0）。 */
function attemptWeight(a: KnowledgeAttempt): number {
  const w = a.weight;
  if (typeof w === 'number' && w > 0) return w;
  return 1;
}

/** 正确率：加权计算。有正确记录时用 加权正确数/加权总数；只有错题时平滑。 */
function calcCorrectRate(attempts: KnowledgeAttempt[]): number {
  const totalWeight = attempts.reduce((acc, a) => acc + attemptWeight(a), 0);
  if (totalWeight <= 0) return 0;
  const correctWeight = attempts.reduce((acc, a) => acc + (a.isCorrect ? attemptWeight(a) : 0), 0);
  if (correctWeight > 0) {
    return correctWeight / totalWeight;
  }
  // 只有错题：平滑，避免直接 0（1 次错题 → 0.33）
  const wrongWeight = totalWeight;
  return 1 - wrongWeight / (wrongWeight + 2);
}

/** 近期表现：最近 N 次作答，越近权重越高（线性衰减）。 */
function calcRecentPerformance(attempts: KnowledgeAttempt[]): number {
  const window = attempts.slice(-RECENT_WINDOW);
  if (window.length === 0) return 0;
  let weightedSum = 0;
  let weightSum = 0;
  window.forEach((a, idx) => {
    const weight = idx + 1; // 越近（idx 越大）权重越高
    weightedSum += (a.isCorrect ? 1 : 0) * weight;
    weightSum += weight;
  });
  return weightSum === 0 ? 0 : weightedSum / weightSum;
}

/** 遗忘曲线：exp(-daysSinceLastAttempt / 30)，时间越近越接近 1。 */
function calcForgettingCurve(attempts: KnowledgeAttempt[]): number {
  if (attempts.length === 0) return 0;
  const last = attempts[attempts.length - 1];
  const lastTime = new Date(last.createdAt).getTime();
  if (Number.isNaN(lastTime)) return 0;
  const now = Date.now();
  const days = Math.max(0, (now - lastTime) / (24 * 60 * 60 * 1000));
  return Math.exp(-days / FORGETTING_HALF_LIFE_DAYS);
}

/** 平均难度。 */
function calcAverageDifficulty(attempts: KnowledgeAttempt[]): number {
  if (attempts.length === 0) return 0.5;
  const sum = attempts.reduce((acc, a) => acc + a.difficulty, 0);
  return sum / attempts.length;
}

/**
 * 计算掌握度。
 * @param attempts 按时间升序（旧 → 新）的知识点作答记录。
 */
export function calculateMastery(attempts: KnowledgeAttempt[]): MasteryResult {
  if (attempts.length === 0) {
    return { mastery: 0.5, trend: 'unknown' };
  }

  const correctRate = calcCorrectRate(attempts);
  const recentPerformance = calcRecentPerformance(attempts);
  const forgettingCurve = calcForgettingCurve(attempts);

  const rawMastery =
    correctRate * MASTERY_WEIGHTS.correctRate +
    recentPerformance * MASTERY_WEIGHTS.recentPerformance +
    forgettingCurve * MASTERY_WEIGHTS.forgettingCurve;

  // 难度修正：难度越高的题，答对越应加分；avgDifficulty 0.5 时系数 1
  const avgDifficulty = calcAverageDifficulty(attempts);
  const difficultyAdjust = 1 + (0.5 - avgDifficulty) * DIFFICULTY_ADJUST_STRENGTH;

  // 重复错误惩罚：错 1 次 0.9^0=1，错 2 次 0.9，错 3 次 0.81...
  const wrongCount = attempts.filter((a) => !a.isCorrect).length;
  const repeatPenalty = Math.pow(REPEAT_PENALTY_BASE, Math.max(0, wrongCount - 1));

  const mastery = clamp(rawMastery * difficultyAdjust * repeatPenalty, MASTERY_MIN, MASTERY_MAX);

  let trend: MasteryResult['trend'];
  if (mastery >= TREND_STRONG) {
    trend = 'strong';
  } else if (mastery >= TREND_MEDIUM) {
    trend = 'medium';
  } else {
    trend = 'weak';
  }

  return { mastery, trend };
}
