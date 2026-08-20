/**
 * database/__tests__/paper-migration.test.ts —— 试卷存储迁移测试（Phase 9.1）。
 *
 * mock expo-sqlite，验证：
 *   - migration 006 创建 papers / paper_questions 表（含 snapshot/config JSON 列）
 *   - 旧数据库（version 5）安全升级到 version 6
 *   - 已有 wrong_questions / image_records 数据不受影响（006 不修改旧表）
 *   - 空数据库初始化执行全链路迁移（含 006）
 *   - snapshot 字段可保存 JSON
 */

const createMockDb = () => ({
  execAsync: jest.fn().mockResolvedValue(undefined),
  getFirstAsync: jest.fn().mockResolvedValue({ user_version: 6 }),
  getAllAsync: jest.fn().mockResolvedValue([]),
  runAsync: jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 0 }),
  withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<void>) => { await fn(); }),
  closeAsync: jest.fn().mockResolvedValue(undefined),
});

let mockDb: ReturnType<typeof createMockDb>;

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockImplementation(async () => mockDb),
}));

import type { SQLiteDatabase } from 'expo-sqlite';
import { up as migrate_006 } from '../migrations/006_papers';
import { getDatabase, closeDatabase, resetDatabase } from '../db';
import type { PaperRow, PaperQuestionRow } from '../types';

describe('migration 006 —— papers / paper_questions 建表', () => {
  beforeEach(async () => {
    await resetDatabase();
    mockDb = createMockDb();
  });

  test('1. papers 表创建成功（含全部字段与索引）', async () => {
    await migrate_006(mockDb as unknown as SQLiteDatabase);

    const joined = (mockDb.execAsync.mock.calls.map((c) => c[0] as string)).join('\n');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS papers');
    expect(joined).toMatch(/id\s+TEXT PRIMARY KEY/);
    expect(joined).toMatch(/title\s+TEXT NOT NULL/);
    expect(joined).toMatch(/subject_id\s+TEXT NOT NULL/);
    expect(joined).toMatch(/question_count\s+INTEGER DEFAULT 0/);
    expect(joined).toMatch(/config\s+TEXT DEFAULT '\{\}'/);
    expect(joined).toMatch(/status\s+TEXT DEFAULT 'draft'/);
    expect(joined).toContain('CREATE INDEX IF NOT EXISTS idx_papers_subject');
  });

  test('2. paper_questions 表创建成功（含 snapshot JSON 列）', async () => {
    await migrate_006(mockDb as unknown as SQLiteDatabase);

    const joined = (mockDb.execAsync.mock.calls.map((c) => c[0] as string)).join('\n');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS paper_questions');
    expect(joined).toMatch(/paper_id\s+TEXT NOT NULL/);
    expect(joined).toMatch(/wrong_question_id\s+TEXT NOT NULL/);
    expect(joined).toMatch(/sort_order\s+INTEGER DEFAULT 0/);
    expect(joined).toMatch(/snapshot\s+TEXT DEFAULT '\{\}'/);
    expect(joined).toContain('ON DELETE CASCADE');
    expect(joined).toContain('CREATE INDEX IF NOT EXISTS idx_pq_paper');
  });

  test('3. 旧数据库（version 5）安全升级到 version 6', async () => {
    mockDb.getFirstAsync.mockResolvedValue({ user_version: 5 });
    await getDatabase();

    expect(mockDb.withTransactionAsync).toHaveBeenCalled();
    const joined = (mockDb.execAsync.mock.calls.map((c) => c[0] as string)).join('\n');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS papers');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS paper_questions');
    expect(joined).toContain('PRAGMA user_version = 6');
    expect(joined).not.toContain('DROP TABLE');
  });

  test('4. 已有 wrong_questions / image_records 数据不受影响（006 不修改旧表）', async () => {
    await migrate_006(mockDb as unknown as SQLiteDatabase);

    const joined = (mockDb.execAsync.mock.calls.map((c) => c[0] as string)).join('\n');
    expect(joined).not.toMatch(/ALTER TABLE (wrong_questions|image_records)/);
    expect(joined).not.toMatch(/DROP TABLE (wrong_questions|image_records)/);
    expect(joined).not.toMatch(/DELETE FROM (wrong_questions|image_records)/);
    expect(joined).not.toMatch(/UPDATE (wrong_questions|image_records)/);
  });

  test('5. snapshot / config 字段可保存 JSON（schema 定义为 TEXT，运行时 JSON.stringify 正常）', async () => {
    const snapshot = {
      questionText: '求 f(x)=x²-4x+3 的最小值',
      options: [] as string[],
      image: 'images/q1.jpg',
      answer: 'x=2',
      knowledgePoints: ['二次函数最值'],
      difficulty: 0.6,
    };
    const config = { subject: 'math', difficulty: [0.3, 0.8], knowledgePoints: ['二次函数'], questionCount: 10 };

    const paper: PaperRow = {
      id: 'p-1', title: '数学错题卷', subject_id: 'math', question_count: 1,
      config: JSON.stringify(config), status: 'completed',
      created_at: '2026-08-20T00:00:00.000Z', updated_at: '2026-08-20T00:00:00.000Z',
    };
    const pq: PaperQuestionRow = {
      id: 'pq-1', paper_id: 'p-1', wrong_question_id: 'wq-1', sort_order: 0,
      snapshot: JSON.stringify(snapshot), created_at: '2026-08-20T00:00:00.000Z',
    };

    expect(JSON.parse(paper.config)).toEqual(config);
    expect(JSON.parse(pq.snapshot)).toEqual(snapshot);
    const parsed = JSON.parse(pq.snapshot) as typeof snapshot;
    expect(parsed.questionText).toBe('求 f(x)=x²-4x+3 的最小值');
    expect(parsed.knowledgePoints).toContain('二次函数最值');
  });

  test('空数据库（version 0）初始化：全链路迁移包含 006', async () => {
    mockDb.getFirstAsync.mockResolvedValue({ user_version: 0 });
    await getDatabase();

    const joined = (mockDb.execAsync.mock.calls.map((c) => c[0] as string)).join('\n');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS wrong_questions');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS papers');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS paper_questions');
    expect(joined).toContain('PRAGMA user_version = 6');
  });

  test('重复执行 migration 006 安全（CREATE TABLE IF NOT EXISTS 幂等）', async () => {
    // 已是最新版本（6）不重复执行迁移
    mockDb.getFirstAsync.mockResolvedValue({ user_version: 6 });
    await getDatabase();
    expect(mockDb.withTransactionAsync).not.toHaveBeenCalled();

    // 直接重复调用迁移函数本身安全（IF NOT EXISTS）
    await migrate_006(mockDb as unknown as SQLiteDatabase);
    await migrate_006(mockDb as unknown as SQLiteDatabase);
    const joined = (mockDb.execAsync.mock.calls.map((c) => c[0] as string)).join('\n');
    expect(joined.match(/CREATE TABLE IF NOT EXISTS papers/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
