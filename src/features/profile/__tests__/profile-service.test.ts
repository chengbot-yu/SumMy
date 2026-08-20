/**
 * features/profile/__tests__/profile-service.test.ts —— 画像服务测试（Phase 6.5）。
 *
 * mock expo-sqlite + Repository，验证 generateLearningProfile：
 *   1. math / chinese / history / politics / geography / japanese 画像生成
 *   2. 多科隔离（各科知识点互不混入）
 *   3. 画像汇总结构正确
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
import { generateLearningProfile } from '../profileService';
import type { WrongQuestionRow } from '../../../database/types';

const db = { runAsync: mockRunAsync, getFirstAsync: mockGetFirstAsync, getAllAsync: mockGetAllAsync } as unknown as SQLiteDatabase;

/** 构造错题行（含 structuredKnowledgePoints）。 */
function makeRow(subjectId: string, id: string, kp: string, category: string, difficulty: number): WrongQuestionRow {
  return {
    id,
    subject_id: subjectId as WrongQuestionRow['subject_id'],
    title: kp,
    status: 'completed',
    vision_status: 'completed',
    vision_provider: 'qwen',
    vision_model: 'qwen3-vl-plus',
    extracted_text: '',
    ocr_confidence: 0.9,
    vision_result: '',
    analysis_status: 'completed',
    analysis_provider: 'deepseek',
    analysis_model: 'deepseek-chat',
    analysis_result: JSON.stringify({
      structuredKnowledgePoints: [{ name: kp, category, confidence: 0.8 }],
    }),
    knowledge_points: '[]',
    error_reason: '',
    difficulty,
    user_answer: '',
    correct_answer: '',
    analysis: '',
    chapter: '',
    favorite: 0,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  };
}

/** 六科各一题。 */
const rowsBySubject: Record<string, WrongQuestionRow> = {
  math: makeRow('math', 'q-math', '二次函数', 'method', 0.6),
  chinese: makeRow('chinese', 'q-chinese', '文言实词', 'concept', 0.5),
  history: makeRow('history', 'q-history', '工业革命', 'memory', 0.4),
  politics: makeRow('politics', 'q-politics', '哲学原理', 'concept', 0.5),
  geography: makeRow('geography', 'q-geo', '气候类型', 'map_analysis', 0.5),
  foreign: makeRow('foreign', 'q-japanese', '助词', 'concept', 0.5),
};

/** 六科常量（与 core/subjects 一致）。 */
const SUBJECT_IDS = ['chinese', 'math', 'foreign', 'politics', 'history', 'geography'];

describe('generateLearningProfile —— 学习画像生成', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // listBySubject → 返回对应科目的错题记录（id 列表）
    mockGetAllAsync.mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (sql.includes('FROM wrong_questions')) {
        const subjectId = params[0] as string;
        const row = rowsBySubject[subjectId];
        if (row) {
          return [{
            id: row.id,
            subject_id: row.subject_id,
            title: row.title,
            status: row.status,
            favorite: row.favorite,
            created_at: row.created_at,
            updated_at: row.updated_at,
          }];
        }
        return [];
      }
      if (sql.includes('FROM knowledge_profile')) {
        return []; // getBySubject 初始为空（画像刚生成前）
      }
      return [];
    });

    // getRawById → 返回对应错题的完整行
    mockGetFirstAsync.mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (sql.includes('FROM wrong_questions WHERE id')) {
        const id = params[0] as string;
        return Object.values(rowsBySubject).find((r) => r.id === id) ?? null;
      }
      if (sql.includes('PRAGMA user_version')) return { user_version: 4 };
      // knowledge_profile 查询（getByKnowledgePoint）→ null
      return null;
    });
  });

  test('1. 数学画像生成：mastery 与 weakPoints 正确', async () => {
    const profile = await generateLearningProfile(db);
    const math = profile.subjects.find((s) => s.subjectId === 'math');
    expect(math).toBeDefined();
    expect(math!.mastery).toBeGreaterThanOrEqual(0);
    expect(math!.mastery).toBeLessThanOrEqual(1);
    // 单次错误 → weakPoints 可能包含（mastery < 0.5 时）
    expect(Array.isArray(math!.weakPoints)).toBe(true);
  });

  test('2-6. 六科画像均生成（math/chinese/history/politics/geography/foreign）', async () => {
    const profile = await generateLearningProfile(db);
    const ids = profile.subjects.map((s) => s.subjectId).sort();
    expect(ids).toEqual(SUBJECT_IDS.slice().sort());
  });

  test('7. 多科隔离：各科 weakPoints 只含本知识点', async () => {
    const profile = await generateLearningProfile(db);
    for (const sp of profile.subjects) {
      const expectedKp = rowsBySubject[sp.subjectId]?.analysis_result;
      const kpName = expectedKp ? JSON.parse(expectedKp).structuredKnowledgePoints[0].name : null;
      if (kpName) {
        const found = sp.weakPoints.find((w) => w.knowledgePoint === kpName);
        // 单次错误且 mastery<0.5 才在 weakPoints；否则不在但不会混入其他科
        for (const w of sp.weakPoints) {
          expect(w.knowledgePoint).toBe(kpName);
        }
      }
    }
  });

  test('7b. upsert 被调用（写库）', async () => {
    await generateLearningProfile(db);
    // 六科各一题 → 至少 1 次 upsert（INSERT 或 UPDATE）
    expect(mockRunAsync).toHaveBeenCalled();
  });

  test('无错题 → 空画像（subjects 空数组）', async () => {
    mockGetAllAsync.mockResolvedValue([]);
    const profile = await generateLearningProfile(db);
    expect(profile.subjects).toEqual([]);
    expect(typeof profile.updatedAt).toBe('string');
  });

  test('画像结构：updatedAt 为 ISO 时间字符串', async () => {
    const profile = await generateLearningProfile(db);
    expect(profile.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});
