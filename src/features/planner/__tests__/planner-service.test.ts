/**
 * features/planner/__tests__/planner-service.test.ts —— 计划服务测试（Phase 6.7）。
 *
 * mock expo-sqlite + trainingService，验证：
 *   1. 生成每日计划
 *   2. 生成 7 天计划
 *   3. 空画像 → 空计划
 *   4. 六科计划
 */

const mockGetAllAsync = jest.fn().mockResolvedValue([]);
const mockGetFirstAsync = jest.fn().mockResolvedValue(null);
const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 0 });

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue({
    execAsync: jest.fn(),
    getFirstAsync: mockGetFirstAsync,
    getAllAsync: mockGetAllAsync,
    runAsync: mockRunAsync,
    withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<void>) => fn()),
    closeAsync: jest.fn(),
  }),
}));

import type { SQLiteDatabase } from 'expo-sqlite';
import { generateDailyPlan, generateWeeklyPlan, generateAIStudyAdvice, generatePlansForNextDays } from '../plannerService';
import type { KnowledgeProfileRow } from '../../../database/types';

const db = { runAsync: mockRunAsync, getFirstAsync: mockGetFirstAsync, getAllAsync: mockGetAllAsync } as unknown as SQLiteDatabase;

const DAY_MS = 24 * 60 * 60 * 1000;

/** 构造 snake_case 画像行（getBySubject 内部 toRecord 期望格式）。 */
function makeRow(subjectId: string, kp: string, mastery: number, wrongCount: number): KnowledgeProfileRow {
  return {
    id: `kp-${subjectId}-${kp}`,
    subject_id: subjectId,
    knowledge_point: kp,
    category: 'method',
    wrong_count: wrongCount,
    correct_count: 0,
    total_attempts: wrongCount,
    mastery,
    trend: mastery < 0.5 ? 'weak' : mastery >= 0.8 ? 'strong' : 'medium',
    last_wrong_at: new Date(Date.now() - 1 * DAY_MS).toISOString(),
    last_correct_at: null,
    created_at: '2026-08-01T00:00:00.000Z',
    updated_at: '2026-08-01T00:00:00.000Z',
  };
}

/** 设置六科画像。 */
function mockSixSubjects() {
  mockGetAllAsync.mockImplementation(async (sql: string, ...params: unknown[]) => {
    if (sql.includes('FROM knowledge_profile')) {
      const subjectId = params[0] as string;
      const map: Record<string, [string, number, number]> = {
        math: ['二次函数', 0.2, 5],
        chinese: ['文言实词', 0.55, 2],
        history: ['工业革命', 0.6, 2],
        politics: ['哲学原理', 0.65, 1],
        geography: ['气候类型', 0.7, 1],
        foreign: ['助词', 0.75, 1],
      };
      const entry = map[subjectId];
      return entry ? [makeRow(subjectId, entry[0], entry[1], entry[2])] : [];
    }
    return [];
  });
}

describe('plannerService —— 学习计划服务', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('1. 生成每日计划（含 goals / estimatedMinutes）', async () => {
    mockGetAllAsync.mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (sql.includes('FROM knowledge_profile')) {
        return params[0] === 'math' ? [makeRow('math', '二次函数', 0.2, 5)] : [];
      }
      return [];
    });
    const plan = await generateDailyPlan(db, '2026-08-20');
    expect(plan.date).toBe('2026-08-20');
    expect(Array.isArray(plan.goals)).toBe(true);
    expect(plan.estimatedMinutes).toBeGreaterThanOrEqual(0);
  });

  test('2. 生成 7 天计划', async () => {
    mockGetAllAsync.mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (sql.includes('FROM knowledge_profile')) {
        return params[0] === 'math' ? [makeRow('math', '二次函数', 0.2, 5)] : [];
      }
      return [];
    });
    const weekly = await generateWeeklyPlan(db, '2026-08-20');
    expect(weekly.days).toHaveLength(7);
    expect(weekly.startDate).toBe('2026-08-20');
    expect(weekly.endDate).toBe('2026-08-26');
  });

  test('3. 空画像 → 空计划（每日/每周）', async () => {
    mockGetAllAsync.mockResolvedValue([]);
    const daily = await generateDailyPlan(db, '2026-08-20');
    expect(daily.goals).toHaveLength(0);
    expect(daily.estimatedMinutes).toBe(0);

    const weekly = await generateWeeklyPlan(db, '2026-08-20');
    expect(weekly.days).toHaveLength(7);
    for (const day of weekly.days) {
      expect(day.goals).toHaveLength(0);
    }
  });

  test('4. 六科计划：全部科目进入画像并生成计划', async () => {
    mockSixSubjects();
    const daily = await generateDailyPlan(db, '2026-08-20');
    // 六科全部有画像 → 至少 1 个目标
    expect(daily.goals.length).toBeGreaterThanOrEqual(1);
    // 科目 id 都在六科内
    const ids = daily.goals.map((g) => g.subjectId);
    const valid = ['chinese', 'math', 'foreign', 'politics', 'history', 'geography'];
    for (const id of ids) {
      expect(valid).toContain(id);
    }
  });

  test('generateAIStudyAdvice：返回模板建议（不调模型）', async () => {
    const schedule = {
      date: '2026-08-20',
      goals: [{ subjectId: 'math', knowledgePoint: '二次函数', tasks: [{ type: 'review' as const, duration: 20, description: '重新整理错题' }] }],
      estimatedMinutes: 20,
    };
    const advice = await generateAIStudyAdvice(schedule);
    expect(advice).toContain('学习计划');
    expect(advice).toContain('数学'.length > 0 ? 'math' : 'math');
  });

  test('generatePlansForNextDays：返回未来 N 天计划', async () => {
    mockSixSubjects();
    const plans = await generatePlansForNextDays(db, 3);
    expect(plans).toHaveLength(3);
    for (const p of plans) {
      expect(typeof p.date).toBe('string');
    }
  });
});
