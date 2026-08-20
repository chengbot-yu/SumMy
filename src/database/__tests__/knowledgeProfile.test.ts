/**
 * database/__tests__/knowledgeProfile.test.ts —— KnowledgeProfileRepository 测试（Phase 6.4）。
 *
 * mock expo-sqlite，验证：
 *   - migration 建表成功（knowledge_profile 表 + UNIQUE 约束）
 *   - create / upsert / getBySubject / getByKnowledgePoint / listWeakPoints / delete
 *   - 学科隔离（japanese/math/history/geography 互不干扰）
 *   - mastery 范围 0~1
 */

const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 0 });
const mockGetFirstAsync = jest.fn();
const mockGetAllAsync = jest.fn().mockResolvedValue([]);
const mockExecAsync = jest.fn().mockResolvedValue(undefined);

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue({
    execAsync: mockExecAsync,
    getFirstAsync: mockGetFirstAsync,
    getAllAsync: mockGetAllAsync,
    runAsync: mockRunAsync,
    withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<void>) => fn()),
    closeAsync: jest.fn(),
  }),
}));

import type { SQLiteDatabase } from 'expo-sqlite';
import { up as migrate_004 } from '../migrations/004_knowledge_profile';
import { KnowledgeProfileRepository } from '../repositories/KnowledgeProfileRepository';

describe('migration 004 —— knowledge_profile 建表', () => {
  test('建表 SQL 包含 knowledge_profile 表与 UNIQUE 约束', async () => {
    const mockDb = {
      execAsync: jest.fn().mockResolvedValue(undefined),
    } as unknown as SQLiteDatabase;

    await migrate_004(mockDb);

    const calls = (mockDb.execAsync as jest.Mock).mock.calls.map((c) => c[0] as string);
    const createTable = calls.find((sql) => sql.includes('CREATE TABLE IF NOT EXISTS knowledge_profile'));
    expect(createTable).toBeDefined();
    expect(createTable).toContain('UNIQUE(subject_id, knowledge_point)');
    // 注意：SQL 用空格对齐，用正则匹配字段定义（容忍多空格）
    expect(createTable).toMatch(/mastery\s+REAL\s+DEFAULT\s+0\.5/);
    expect(createTable).toMatch(/trend\s+TEXT\s+DEFAULT\s+'unknown'/);
  });
});

describe('KnowledgeProfileRepository', () => {
  let repo: KnowledgeProfileRepository;
  const db = { runAsync: mockRunAsync, getFirstAsync: mockGetFirstAsync, getAllAsync: mockGetAllAsync } as unknown as SQLiteDatabase;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = new KnowledgeProfileRepository(db);
  });

  /** 构造 mock 行（row 结构）。 */
  function makeRow(overrides: Partial<Record<string, unknown>> = {}) {
    return {
      id: 'kp-1',
      subject_id: 'math',
      knowledge_point: '二次函数',
      category: 'method',
      wrong_count: 3,
      correct_count: 1,
      total_attempts: 4,
      mastery: 0.4,
      trend: 'weak',
      last_wrong_at: '2026-08-18T00:00:00.000Z',
      last_correct_at: '2026-08-17T00:00:00.000Z',
      created_at: '2026-08-01T00:00:00.000Z',
      updated_at: '2026-08-18T00:00:00.000Z',
      ...overrides,
    };
  }

  test('insert：create 写入所有字段', async () => {
    const record = await repo.create({
      subjectId: 'math',
      knowledgePoint: '二次函数',
      category: 'method',
      wrongCount: 3,
      correctCount: 1,
      totalAttempts: 4,
      mastery: 0.4,
      trend: 'weak',
    });

    expect(mockRunAsync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO knowledge_profile'),
      expect.any(String), // id
      'math',
      '二次函数',
      'method',
      3,
      1,
      4,
      0.4,
      'weak',
      null,
      null,
      expect.any(String),
      expect.any(String),
    );
    expect(record.mastery).toBe(0.4);
    expect(record.trend).toBe('weak');
  });

  test('upsert 新知识点 → create', async () => {
    mockGetFirstAsync.mockResolvedValueOnce(null);
    const record = await repo.upsert({ subjectId: 'history', knowledgePoint: '工业革命', mastery: 0.3 });

    expect(mockRunAsync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO knowledge_profile'),
      expect.any(String), // id
      'history',
      '工业革命',
      '',      // category 默认
      0,       // wrongCount 默认
      0,       // correctCount 默认
      0,       // totalAttempts 默认
      0.3,     // mastery
      'unknown', // trend 默认
      null,    // lastWrongAt
      null,    // lastCorrectAt
      expect.any(String), // created_at
      expect.any(String), // updated_at
    );
    expect(record.subjectId).toBe('history');
    expect(record.knowledgePoint).toBe('工业革命');
  });

  test('upsert 已存在 → UPDATE 增量更新', async () => {
    mockGetFirstAsync.mockResolvedValueOnce(makeRow({ subject_id: 'math', knowledge_point: '二次函数' }));
    const record = await repo.upsert({
      subjectId: 'math',
      knowledgePoint: '二次函数',
      wrongCount: 5,
      mastery: 0.25,
    });

    expect(mockRunAsync).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE knowledge_profile'),
      expect.anything(), // category 保留原值
      5,                 // wrongCount 更新
      1,                 // correctCount 保留
      4,                 // totalAttempts 保留
      0.25,              // mastery 更新
      'weak',            // trend 保留
      expect.anything(),
      expect.anything(),
      expect.any(String),
      'kp-1',            // id
    );
    expect(record.wrongCount).toBe(5);
    expect(record.mastery).toBe(0.25);
    expect(record.correctCount).toBe(1); // 未传字段保留
  });

  test('getBySubject：按科目查询（学科隔离）', async () => {
    mockGetAllAsync.mockResolvedValueOnce([
      makeRow({ subject_id: 'math', knowledge_point: '二次函数', mastery: 0.3 }),
      makeRow({ subject_id: 'math', knowledge_point: '导数', mastery: 0.6 }),
    ]);
    const records = await repo.getBySubject('math');

    expect(mockGetAllAsync).toHaveBeenCalledWith(
      expect.stringContaining('WHERE subject_id = ?'),
      'math',
    );
    expect(records).toHaveLength(2);
    expect(records[0].knowledgePoint).toBe('二次函数');
  });

  test('学科隔离：japanese/math/history/geography 数据互不干扰（按 subject_id 查询）', async () => {
    // 模拟 4 个学科各一条，查询只返回对应学科
    for (const [subject, kp] of [['japanese', '助词'], ['math', '二次函数'], ['history', '工业革命'], ['geography', '农业区位']] as const) {
      mockGetAllAsync.mockResolvedValueOnce([makeRow({ subject_id: subject, knowledge_point: kp })]);
      const records = await repo.getBySubject(subject);
      expect(records).toHaveLength(1);
      expect(records[0].subjectId).toBe(subject);
      expect(records[0].knowledgePoint).toBe(kp);
    }
  });

  test('getByKnowledgePoint：按学科+知识点查询', async () => {
    mockGetFirstAsync.mockResolvedValueOnce(makeRow());
    const record = await repo.getByKnowledgePoint('math', '二次函数');

    expect(mockGetFirstAsync).toHaveBeenCalledWith(
      expect.stringContaining('WHERE subject_id = ? AND knowledge_point = ?'),
      'math',
      '二次函数',
    );
    expect(record).not.toBeNull();
    expect(record?.knowledgePoint).toBe('二次函数');
  });

  test('getByKnowledgePoint：不存在 → null', async () => {
    mockGetFirstAsync.mockResolvedValueOnce(null);
    const record = await repo.getByKnowledgePoint('math', '不存在知识点');
    expect(record).toBeNull();
  });

  test('listWeakPoints：mastery < 阈值且按 mastery 升序', async () => {
    mockGetAllAsync.mockResolvedValueOnce([
      makeRow({ knowledge_point: '二次函数', mastery: 0.2 }),
      makeRow({ knowledge_point: '导数', mastery: 0.45 }),
    ]);
    const records = await repo.listWeakPoints('math', { masteryBelow: 0.5 });

    expect(mockGetAllAsync).toHaveBeenCalledWith(
      expect.stringContaining('WHERE subject_id = ? AND mastery < ?'),
      'math',
      0.5,
      20, // 默认 limit
    );
    expect(records).toHaveLength(2);
    // SQL ORDER BY mastery ASC 由 mock 顺序体现
    expect(records[0].mastery).toBe(0.2);
    expect(records[1].mastery).toBe(0.45);
  });

  test('mastery 范围 0~1：create/upsert 后值在合法范围', async () => {
    mockGetFirstAsync.mockResolvedValueOnce(null);
    const record = await repo.upsert({ subjectId: 'geography', knowledgePoint: '气候类型', mastery: 0.8 });
    expect(record.mastery).toBeGreaterThanOrEqual(0);
    expect(record.mastery).toBeLessThanOrEqual(1);
    expect(record.mastery).toBe(0.8);
  });

  test('delete：按学科+知识点删除', async () => {
    await repo.delete('math', '二次函数');
    expect(mockRunAsync).toHaveBeenCalledWith(
      'DELETE FROM knowledge_profile WHERE subject_id = ? AND knowledge_point = ?',
      'math',
      '二次函数',
    );
  });

  test('toRecord 映射：snake_case → camelCase 完整', async () => {
    mockGetFirstAsync.mockResolvedValueOnce(makeRow());
    const record = await repo.getByKnowledgePoint('math', '二次函数');
    expect(record).toEqual(
      expect.objectContaining({
        subjectId: 'math',
        knowledgePoint: '二次函数',
        category: 'method',
        wrongCount: 3,
        correctCount: 1,
        totalAttempts: 4,
        mastery: 0.4,
        trend: 'weak',
        lastWrongAt: '2026-08-18T00:00:00.000Z',
        lastCorrectAt: '2026-08-17T00:00:00.000Z',
      }),
    );
  });
});
