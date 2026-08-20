/**
 * features/training/__tests__/recommendation-engine.test.ts —— 推荐引擎测试（Phase 6.6）。
 *
 * 覆盖：
 *   1. 最低 mastery 优先
 *   2. 高错误次数优先
 *   3. 遗忘风险排序
 *   4. 六科均可推荐
 *   5. 弱知识点生成复习任务
 *   6. 强知识点生成挑战任务
 */

import { recommendKnowledgePoints, calculateWeakScore, selectTrainingType } from '../recommendationEngine';
import type { KnowledgeProfileRecord } from '../../../database/repositories/KnowledgeProfileRepository';

function makeRecord(overrides: Partial<KnowledgeProfileRecord>): KnowledgeProfileRecord {
  return {
    id: 'kp-1',
    subjectId: 'math',
    knowledgePoint: '二次函数',
    category: 'method',
    wrongCount: 1,
    correctCount: 0,
    totalAttempts: 1,
    mastery: 0.4,
    trend: 'weak',
    lastWrongAt: new Date().toISOString(),
    lastCorrectAt: null,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
    ...overrides,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

describe('recommendKnowledgePoints —— 推荐排序', () => {
  test('1. 最低 mastery 优先（其余条件相同）', () => {
    const low = makeRecord({ id: 'a', knowledgePoint: '低掌握度', mastery: 0.2 });
    const high = makeRecord({ id: 'b', knowledgePoint: '高掌握度', mastery: 0.9 });
    const result = recommendKnowledgePoints([high, low]);
    expect(result[0].knowledgePoint).toBe('低掌握度');
    expect(result[1].knowledgePoint).toBe('高掌握度');
  });

  test('2. 高错误次数优先', () => {
    const manyWrong = makeRecord({ id: 'a', knowledgePoint: '错很多', wrongCount: 10, totalAttempts: 12, mastery: 0.3 });
    const fewWrong = makeRecord({ id: 'b', knowledgePoint: '错很少', wrongCount: 1, totalAttempts: 2, mastery: 0.3 });
    const result = recommendKnowledgePoints([fewWrong, manyWrong]);
    expect(result[0].knowledgePoint).toBe('错很多');
  });

  test('3. 遗忘风险排序：长期未复习（60天）优先于无复习记录（null）', () => {
    // 两者 recentWrong 均为 0（60 天超出 7 天窗口；null 无记录）；
    // 仅 forgettingRisk 不同：60 天 → 1.0，null → 0.5
    const longAgo = makeRecord({
      id: 'a', knowledgePoint: '长期未复习',
      lastWrongAt: new Date(Date.now() - 60 * DAY_MS).toISOString(),
    });
    const never = makeRecord({
      id: 'b', knowledgePoint: '无复习记录',
      lastWrongAt: null,
    });
    const result = recommendKnowledgePoints([never, longAgo]);
    expect(result[0].knowledgePoint).toBe('长期未复习');
  });

  test('4. 六科均可推荐（无学科分支）', () => {
    const subjects = ['math', 'chinese', 'foreign', 'politics', 'history', 'geography'];
    for (const s of subjects) {
      const records = [makeRecord({ subjectId: s, knowledgePoint: `知识点-${s}`, mastery: 0.3 })];
      const result = recommendKnowledgePoints(records);
      expect(result).toHaveLength(1);
      expect(result[0].subjectId).toBe(s);
    }
  });

  test('5. 弱知识点（mastery<0.4）→ review_wrong_question 任务', () => {
    const rec = makeRecord({ mastery: 0.2, wrongCount: 5 });
    expect(selectTrainingType(rec.mastery)).toBe('review_wrong_question');
    const result = recommendKnowledgePoints([rec]);
    expect(result[0].taskType).toBe('review_wrong_question');
    expect(result[0].reason).toContain('基础薄弱');
  });

  test('6. 强知识点（mastery>=0.7）→ challenge_question 任务', () => {
    const rec = makeRecord({ mastery: 0.85, wrongCount: 1 });
    expect(selectTrainingType(rec.mastery)).toBe('challenge_question');
    const result = recommendKnowledgePoints([rec]);
    expect(result[0].taskType).toBe('challenge_question');
    expect(result[0].reason).toContain('挑战提高');
  });

  test('6b. 中等掌握度（0.4-0.7）→ similar_question', () => {
    expect(selectTrainingType(0.5)).toBe('similar_question');
  });

  test('limit 生效', () => {
    const records = [
      makeRecord({ id: 'a', knowledgePoint: 'A', mastery: 0.1 }),
      makeRecord({ id: 'b', knowledgePoint: 'B', mastery: 0.2 }),
      makeRecord({ id: 'c', knowledgePoint: 'C', mastery: 0.3 }),
    ];
    expect(recommendKnowledgePoints(records, 2)).toHaveLength(2);
  });

  test('calculateWeakScore：全错+低掌握+近期 → 高分', () => {
    const rec = makeRecord({ mastery: 0.1, wrongCount: 5, totalAttempts: 5 });
    const score = calculateWeakScore(rec);
    expect(score).toBeGreaterThan(0.5);
  });

  test('calculateWeakScore：全对+高掌握 → 低分', () => {
    const rec = makeRecord({ mastery: 0.95, wrongCount: 0, correctCount: 10, totalAttempts: 10 });
    const score = calculateWeakScore(rec);
    expect(score).toBeLessThan(0.3);
  });
});
