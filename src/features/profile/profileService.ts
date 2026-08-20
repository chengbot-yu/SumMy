/**
 * features/profile/profileService.ts —— 学习画像计算服务（Phase 6.5）。
 *
 * 流程：
 *   wrong_questions（全量）
 *     ↓ knowledgeExtractor 提取知识点
 *     ↓ 按 (subjectId, knowledgePoint) 聚合
 *     ↓ masteryCalculator 计算掌握度
 *     ↓ KnowledgeProfileRepository.upsert() 写库
 *     ↓ 汇总 LearningProfile
 *
 * 学科无关：math/chinese/foreign/politics/history/geography 全部走同一逻辑。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import { SUBJECTS, type SubjectId } from '../../core/subjects';
import type { WrongQuestionRow } from '../../database/types';
import { WrongQuestionRepository } from '../../database/repositories/WrongQuestionRepository';
import { KnowledgeProfileRepository } from '../../database/repositories/KnowledgeProfileRepository';
import { TrainingAttemptRepository } from '../../database/repositories/TrainingAttemptRepository';
import { extractKnowledgePoints } from './knowledgeExtractor';
import { calculateMastery } from './masteryCalculator';
import { WEAK_POINT_THRESHOLD, PROFILE_FETCH_LIMIT } from './constants';
import type { ExtractedKnowledgePoint, KnowledgeAttempt, LearningProfile, SubjectProfile } from './types';

/** 聚合中间态：一个知识点的全部作答。 */
interface KnowledgeAggregate {
  subjectId: string;
  knowledgePoint: string;
  category: string;
  attempts: KnowledgeAttempt[];
}

/**
 * 生成全科学习画像并写入 knowledge_profile 表。
 * @param db 数据库实例
 * @returns 汇总画像（不依赖写库结果，纯聚合计算）
 */
export async function generateLearningProfile(db: SQLiteDatabase): Promise<LearningProfile> {
  const wqRepo = new WrongQuestionRepository(db);
  const kpRepo = new KnowledgeProfileRepository(db);

  // 1. 读取全部错题（遍历六科，每科全量）
  const allRows: WrongQuestionRow[] = [];
  for (const subject of SUBJECTS) {
    const records = await wqRepo.listBySubject(subject.id, { limit: PROFILE_FETCH_LIMIT });
    for (const record of records) {
      const raw = await wqRepo.getRawById(record.id);
      if (raw) allRows.push(raw);
    }
  }

  // 2. 提取知识点并聚合
  const aggregates = new Map<string, KnowledgeAggregate>();
  for (const row of allRows) {
    const extracted = extractKnowledgePoints(row);
    for (const kp of extracted) {
      const key = `${kp.subjectId}::${kp.knowledgePoint}`;
      let agg = aggregates.get(key);
      if (!agg) {
        agg = {
          subjectId: kp.subjectId,
          knowledgePoint: kp.knowledgePoint,
          category: kp.category,
          attempts: [],
        };
        aggregates.set(key, agg);
      }
      // 同一条错题同一知识点只记一次作答（错题即一次错误尝试）
      agg.attempts.push({
        isCorrect: false,
        difficulty: kp.difficulty,
        createdAt: kp.createdAt,
      });
    }
  }

  // 2b. 合并训练作答记录（Phase 7.3：权重 0.5，避免一次训练直接改变画像）
  const taRepo = new TrainingAttemptRepository(db);
  for (const agg of aggregates.values()) {
    const trainingAttempts = await taRepo.listByKnowledgePoint(agg.subjectId, agg.knowledgePoint);
    for (const ta of trainingAttempts) {
      agg.attempts.push({
        isCorrect: ta.isCorrect,
        difficulty: ta.difficulty,
        createdAt: ta.createdAt,
        weight: 0.5,
      });
    }
  }

  // 3. 计算掌握度并 upsert
  const subjectMap = new Map<string, SubjectProfile>();
  for (const agg of aggregates.values()) {
    const result = calculateMastery(agg.attempts);

    await kpRepo.upsert({
      subjectId: agg.subjectId,
      knowledgePoint: agg.knowledgePoint,
      category: agg.category,
      wrongCount: agg.attempts.filter((a) => !a.isCorrect).length,
      correctCount: agg.attempts.filter((a) => a.isCorrect).length,
      totalAttempts: agg.attempts.length,
      mastery: result.mastery,
      trend: result.trend,
      // 最近一次错误（错题或训练错误）
      lastWrongAt: agg.attempts.filter((a) => !a.isCorrect).slice(-1)[0]?.createdAt ?? null,
      lastCorrectAt: agg.attempts.filter((a) => a.isCorrect).slice(-1)[0]?.createdAt ?? null,
    });

    // 汇总画像
    let sp = subjectMap.get(agg.subjectId);
    if (!sp) {
      sp = { subjectId: agg.subjectId, mastery: 0.5, weakPoints: [] };
      subjectMap.set(agg.subjectId, sp);
    }
    if (result.mastery < WEAK_POINT_THRESHOLD) {
      sp.weakPoints.push({
        knowledgePoint: agg.knowledgePoint,
        mastery: result.mastery,
        wrongCount: agg.attempts.filter((a) => !a.isCorrect).length,
      });
    }
  }

  // 4. 计算各科平均掌握度
  const subjects: SubjectProfile[] = [];
  for (const sp of subjectMap.values()) {
    const values = sp.weakPoints.map((w) => w.mastery);
    // 所有知识点（含非薄弱）的平均：重新收集
    subjects.push(await finalizeSubjectProfile(sp, kpRepo));
  }

  return {
    subjects,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 汇总单科画像：从 knowledge_profile 读取该科全部画像行，
 * 计算平均掌握度 + 薄弱点（用于画像最终形态，保证写库结果一致）。
 */
async function finalizeSubjectProfile(
  sp: SubjectProfile,
  kpRepo: KnowledgeProfileRepository,
): Promise<SubjectProfile> {
  const rows = await kpRepo.getBySubject(sp.subjectId);
  if (rows.length === 0) return sp;

  const totalMastery = rows.reduce((acc, r) => acc + r.mastery, 0);
  const avgMastery = totalMastery / rows.length;

  const weakPoints = rows
    .filter((r) => r.mastery < WEAK_POINT_THRESHOLD)
    .map((r) => ({
      knowledgePoint: r.knowledgePoint,
      mastery: r.mastery,
      wrongCount: r.wrongCount,
    }))
    .sort((a, b) => a.mastery - b.mastery);

  return {
    subjectId: sp.subjectId,
    mastery: avgMastery,
    weakPoints,
  };
}

/** 便捷方法：按学科生成画像（供单科刷新）。 */
export async function generateSubjectProfile(
  db: SQLiteDatabase,
  subjectId: SubjectId,
): Promise<SubjectProfile> {
  const profile = await generateLearningProfile(db);
  return profile.subjects.find((s) => s.subjectId === subjectId) ?? {
    subjectId,
    mastery: 0.5,
    weakPoints: [],
  };
}
