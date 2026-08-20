/**
 * database/__tests__/training-attempt.test.ts —— 训练作答记录测试（Phase 7.3）。
 *
 * mock expo-sqlite，验证：
 *   - migration 005 建表成功
 *   - insert（正确/错误记录）
 *   - query（按知识点/按科目/最近 N 条）
 */

const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 0 });
const mockGetFirstAsync = jest.fn();
const mockGetAllAsync = jest.fn().mockResolvedValue([]);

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
import { up as migrate_005 } from '../migrations/005_training_attempts';
import { TrainingAttemptRepository } from '../repositories/TrainingAttemptRepository';
import type { TrainingAttemptRow } from '../types';

describe('migration 005 —— training_attempts 建表', () => {
  test('建表 SQL 包含表与索引', async () => {
    const mockDb = { execAsync: jest.fn().mockResolvedValue(undefined) } as unknown as SQLiteDatabase;
    await migrate_005(mockDb);

    const calls = (mockDb.execAsync as jest.Mock).mock.calls.map((c) => c[0] as string);
    const joined = calls.join('\n');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS training_attempts');
    expect(joined).toMatch(/is_correct\s+INTEGER\s+NOT NULL\s+DEFAULT\s+0/);
    expect(joined).toContain('CREATE INDEX IF NOT EXISTS idx_ta_subject');
    expect(joined).toContain('CREATE INDEX IF NOT EXISTS idx_ta_kp');
  });
});

describe('TrainingAttemptRepository', () => {
  let repo: TrainingAttemptRepository;
  const db = { runAsync: mockRunAsync, getFirstAsync: mockGetFirstAsync, getAllAsync: mockGetAllAsync } as unknown as SQLiteDatabase;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = new TrainingAttemptRepository(db);
  });

  function makeRow(overrides: Partial<TrainingAttemptRow> = {}): TrainingAttemptRow {
    return {
      id: 'ta-1',
      subject_id: 'math',
      knowledge_point: '二次函数',
      question_id: 'gen-123',
      is_correct: 1,
      difficulty: 0.6,
      created_at: '2026-08-20T00:00:00.000Z',
      ...overrides,
    };
  }

  test('insert：正确记录写入', async () => {
    const rec = await repo.create({
      subjectId: 'math',
      knowledgePoint: '二次函数',
      questionId: 'gen-123',
      isCorrect: true,
      difficulty: 0.6,
    });

    expect(mockRunAsync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO training_attempts'),
      expect.any(String),
      'math',
      '二次函数',
      'gen-123',
      1,
      0.6,
      expect.any(String),
    );
    expect(rec.isCorrect).toBe(true);
    expect(rec.subjectId).toBe('math');
  });

  test('insert：错误记录写入（is_correct=0）', async () => {
    const rec = await repo.create({
      subjectId: 'history',
      knowledgePoint: '工业革命',
      isCorrect: false,
    });
    expect(mockRunAsync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO training_attempts'),
      expect.any(String),
      'history',
      '工业革命',
      '',
      0,
      0.5, // 默认难度
      expect.any(String),
    );
    expect(rec.isCorrect).toBe(false);
  });

  test('query：按知识点查询', async () => {
    mockGetAllAsync.mockResolvedValueOnce([
      makeRow({ is_correct: 0 }),
      makeRow({ id: 'ta-2', is_correct: 1 }),
    ]);
    const records = await repo.listByKnowledgePoint('math', '二次函数');

    expect(mockGetAllAsync).toHaveBeenCalledWith(
      expect.stringContaining('WHERE subject_id = ? AND knowledge_point = ?'),
      'math',
      '二次函数',
    );
    expect(records).toHaveLength(2);
    expect(records[0].isCorrect).toBe(false);
    expect(records[1].isCorrect).toBe(true);
  });

  test('query：按科目查询', async () => {
    mockGetAllAsync.mockResolvedValueOnce([makeRow()]);
    const records = await repo.listBySubject('math');
    expect(mockGetAllAsync).toHaveBeenCalledWith(
      expect.stringContaining('WHERE subject_id = ?'),
      'math',
    );
    expect(records).toHaveLength(1);
  });

  test('query：最近 N 条（时间倒序 + LIMIT）', async () => {
    mockGetAllAsync.mockResolvedValueOnce([makeRow()]);
    const records = await repo.listRecentByKnowledgePoint('math', '二次函数', 5);
    expect(mockGetAllAsync).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY created_at DESC'),
      'math',
      '二次函数',
      5,
    );
    expect(records).toHaveLength(1);
  });

  test('多学科：japanese/geography 记录正常保存', async () => {
    for (const [subject, kp] of [['foreign', '助词'], ['geography', '气候类型']] as const) {
      mockRunAsync.mockClear();
      await repo.create({ subjectId: subject, knowledgePoint: kp, isCorrect: true });
      expect(mockRunAsync).toHaveBeenCalledWith(
        expect.any(String), // SQL
        expect.any(String), // id
        subject,
        kp,
        '',      // questionId 默认
        1,       // is_correct
        0.5,     // difficulty 默认
        expect.any(String), // created_at
      );
    }
  });
});
