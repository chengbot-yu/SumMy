/**
 * features/training/recommendationEngine.ts —— 自适应训练推荐引擎（Phase 6.6）。
 *
 * 输入：某科全部知识点画像记录（KnowledgeProfileRecord[]，含完整统计）。
 * 输出：按综合薄弱评分排序的推荐列表。
 *
 * 综合评分（weakScore，越高越优先训练）：
 *   weakScore = (1-mastery)*0.5
 *             + wrongFrequency*0.2
 *             + recentWrong*0.2
 *             + forgettingRisk*0.1
 *
 * 训练类型：
 *   mastery < 0.4                    → review_wrong_question（基础薄弱，重新理解）
 *   0.4 <= mastery < 0.7             → similar_question（迁移能力）
 *   mastery >= 0.7                   → challenge_question（巩固提高）
 *
 * 学科无关：对全部科目走同一逻辑，无 if(subject===...) 分支。
 */

import type { KnowledgeProfileRecord } from '../../database/repositories/KnowledgeProfileRepository';
import type { TrainingRecommendation, TrainingTaskType } from './trainingTypes';
import {
  WEAK_SCORE_WEIGHTS,
  REVIEW_THRESHOLD,
  CHALLENGE_THRESHOLD,
  RECENT_WRONG_WINDOW_DAYS,
  FORGETTING_RISK_DAYS,
} from './trainingConstants';

/** 错误频率：错误占比（wrongCount / totalAttempts，无记录时 0）。 */
function calcWrongFrequency(record: KnowledgeProfileRecord): number {
  if (record.totalAttempts <= 0) return 0;
  return record.wrongCount / record.totalAttempts;
}

/** 近期错误：lastWrongAt 在窗口内 → 1，否则按时间衰减。 */
function calcRecentWrong(record: KnowledgeProfileRecord): number {
  if (!record.lastWrongAt) return 0;
  const last = new Date(record.lastWrongAt).getTime();
  if (Number.isNaN(last)) return 0;
  const days = Math.max(0, (Date.now() - last) / (24 * 60 * 60 * 1000));
  if (days <= RECENT_WRONG_WINDOW_DAYS) return 1;
  // 超过窗口后线性衰减
  return Math.max(0, 1 - (days - RECENT_WRONG_WINDOW_DAYS) / 30);
}

/** 遗忘风险：长期未复习（lastWrongAt 距今越久风险越高），无记录视为 0.5。 */
function calcForgettingRisk(record: KnowledgeProfileRecord): number {
  if (!record.lastWrongAt) return 0.5;
  const last = new Date(record.lastWrongAt).getTime();
  if (Number.isNaN(last)) return 0.5;
  const days = Math.max(0, (Date.now() - last) / (24 * 60 * 60 * 1000));
  return Math.min(1, days / FORGETTING_RISK_DAYS);
}

/** 根据掌握度选择训练类型。 */
export function selectTrainingType(mastery: number): TrainingTaskType {
  if (mastery < REVIEW_THRESHOLD) return 'review_wrong_question';
  if (mastery < CHALLENGE_THRESHOLD) return 'similar_question';
  return 'challenge_question';
}

/** 生成人读推荐理由。 */
function buildReason(record: KnowledgeProfileRecord, taskType: TrainingTaskType): string {
  const base = `${record.knowledgePoint} 掌握度 ${record.mastery.toFixed(2)}，累计错误 ${record.wrongCount} 次`;
  switch (taskType) {
    case 'review_wrong_question':
      return `${base}，基础薄弱，建议重新理解后复习错题`;
    case 'similar_question':
      return `${base}，需要迁移能力，建议练习相似题`;
    case 'challenge_question':
      return `${base}，掌握较好，建议挑战提高`;
  }
}

/**
 * 计算单个知识点的综合薄弱评分（纯函数，可单测）。
 */
export function calculateWeakScore(record: KnowledgeProfileRecord): number {
  const masteryTerm = (1 - record.mastery) * WEAK_SCORE_WEIGHTS.mastery;
  const wrongFrequencyTerm = calcWrongFrequency(record) * WEAK_SCORE_WEIGHTS.wrongFrequency;
  const recentWrongTerm = calcRecentWrong(record) * WEAK_SCORE_WEIGHTS.recentWrong;
  const forgettingRiskTerm = calcForgettingRisk(record) * WEAK_SCORE_WEIGHTS.forgettingRisk;
  return masteryTerm + wrongFrequencyTerm + recentWrongTerm + forgettingRiskTerm;
}

/**
 * 推荐引擎：对单科全部知识点画像排序，返回推荐列表（按 weakScore 降序）。
 * @param records 单科知识点画像记录
 * @param limit 最多返回数量（默认全部，由调用方决定）
 */
export function recommendKnowledgePoints(
  records: KnowledgeProfileRecord[],
  limit?: number,
): TrainingRecommendation[] {
  const recommendations: TrainingRecommendation[] = records.map((record) => {
    const weakScore = calculateWeakScore(record);
    const taskType = selectTrainingType(record.mastery);
    return {
      subjectId: record.subjectId,
      knowledgePoint: record.knowledgePoint,
      category: record.category,
      mastery: record.mastery,
      wrongCount: record.wrongCount,
      totalAttempts: record.totalAttempts,
      weakScore,
      taskType,
      reason: buildReason(record, taskType),
    };
  });

  recommendations.sort((a, b) => b.weakScore - a.weakScore);

  return limit !== undefined ? recommendations.slice(0, limit) : recommendations;
}
