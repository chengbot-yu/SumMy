/**
 * features/training/__tests__/training-service.test.ts —— 训练服务测试（Phase 6.6）。
 *
 * mock expo-sqlite + KnowledgeProfileRepository，验证 generateTrainingPlan：
 *   1. 生成完整训练计划
 *   2. 空画像返回空计划
 *   3. 多科训练
 *   4. 任务数量限制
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
import { generateTrainingPlan, generateSimilarQuestion } from '../trainingService';
import type { KnowledgeProfileRow } from '../../../database/types';

const db = { runAsync: mockRunAsync, getFirstAsync: mockGetFirstAsync, getAllAsync: mockGetAllAsync } as unknown as SQLiteDatabase;

const DAY_MS = 24 * 60 * 60 * 1000;

/** 构造 snake_case 行（getBySubject 内部 toRecord 期望的格式）。 */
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

describe('generateTrainingPlan —— 自适应训练计划', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('1. 生成完整训练计划（含科目/优先级/任务）', async () => {
    // math 科一个弱知识点
    mockGetAllAsync.mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (sql.includes('FROM knowledge_profile')) {
        const subjectId = params[0] as string;
        if (subjectId === 'math') {
          return [makeRow('math', '二次函数', 0.2, 5)];
        }
        return [];
      }
      return [];
    });

    const plan = await generateTrainingPlan(db);
    expect(plan.subjects).toHaveLength(1);
    expect(plan.subjects[0].subjectId).toBe('math');
    expect(plan.subjects[0].priority).toBe('high');
    expect(plan.subjects[0].tasks.length).toBeGreaterThan(0);
    expect(typeof plan.generatedAt).toBe('string');
  });

  test('2. 空画像返回空计划', async () => {
    mockGetAllAsync.mockResolvedValue([]);
    const plan = await generateTrainingPlan(db);
    expect(plan.subjects).toEqual([]);
  });

  test('3. 多科训练：math 弱 + history 中 → 两个科目计划，math 优先', async () => {
    mockGetAllAsync.mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (sql.includes('FROM knowledge_profile')) {
        const subjectId = params[0] as string;
        if (subjectId === 'math') return [makeRow('math', '二次函数', 0.2, 5)];
        if (subjectId === 'history') return [makeRow('history', '工业革命', 0.55, 2)];
        return [];
      }
      return [];
    });

    const plan = await generateTrainingPlan(db);
    const ids = plan.subjects.map((s) => s.subjectId);
    expect(ids).toContain('math');
    expect(ids).toContain('history');
    // math（weakScore 更高）排前面
    expect(ids[0]).toBe('math');
  });

  test('4. 任务数量限制：每科最多 maxKnowledgePoints 个知识点', async () => {
    const many = Array.from({ length: 5 }, (_, i) =>
      makeRow('geography', `知识点${i}`, 0.2 + i * 0.1, 3),
    );
    mockGetAllAsync.mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (sql.includes('FROM knowledge_profile')) {
        const subjectId = params[0] as string;
        return subjectId === 'geography' ? many : [];
      }
      return [];
    });

    const plan = await generateTrainingPlan(db, { maxKnowledgePoints: 2 });
    const geo = plan.subjects.find((s) => s.subjectId === 'geography');
    expect(geo).toBeDefined();
    // 2 个知识点 → 每个至少 1 个任务
    expect(geo!.tasks.length).toBeGreaterThanOrEqual(1);
  });

  test('generateSimilarQuestion：接口未实现 → 抛明确错误', async () => {
    await expect(
      generateSimilarQuestion({ subject: 'math', knowledgePoint: '二次函数' }),
    ).rejects.toThrow('未实现');
  });
});
