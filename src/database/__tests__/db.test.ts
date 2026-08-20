/**
 * database/__tests__/db.test.ts —— 数据库初始化 + 迁移逻辑测试。
 */

// 创建 mock 数据库对象
const createMockDb = () => ({
  execAsync: jest.fn().mockResolvedValue(undefined),
  getFirstAsync: jest.fn().mockResolvedValue({ user_version: 0 }),
  withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<void>) => { await fn(); }),
  runAsync: jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 0 }),
  getAllAsync: jest.fn().mockResolvedValue([]),
  closeAsync: jest.fn().mockResolvedValue(undefined),
});

let mockDb: ReturnType<typeof createMockDb>;

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockImplementation(async () => mockDb),
}));

import { getDatabase, closeDatabase, resetDatabase } from '../db';

beforeEach(async () => {
  await resetDatabase();
  mockDb = createMockDb();
});

describe('getDatabase', () => {
  test('首次调用：启用外键 + WAL + 迁移', async () => {
    await getDatabase();

    const execCalls = mockDb.execAsync.mock.calls.map((c: any[]) => c[0] as string);
    expect(execCalls).toContain('PRAGMA foreign_keys = ON;');
    expect(execCalls).toContain('PRAGMA journal_mode = WAL;');
    expect(mockDb.getFirstAsync).toHaveBeenCalledWith('PRAGMA user_version;');
    expect(mockDb.withTransactionAsync).toHaveBeenCalled();
  });

  test('已是最新版本（version=6）：跳过迁移', async () => {
    mockDb.getFirstAsync.mockResolvedValue({ user_version: 6 });
    await getDatabase();
    expect(mockDb.withTransactionAsync).not.toHaveBeenCalled();
  });

  test('第二次调用返回同一实例', async () => {
    const db1 = await getDatabase();
    const db2 = await getDatabase();
    expect(db1).toBe(db2);
  });

  test('closeDatabase 关闭后重新初始化', async () => {
    await getDatabase();
    await closeDatabase();
    // 重新获取
    mockDb.getFirstAsync.mockResolvedValue({ user_version: 5 });
    await getDatabase();
    expect(mockDb.closeAsync).toHaveBeenCalled();
  });
});

describe('迁移脚本', () => {
  test('v1 建表：包含 CREATE TABLE 和 INSERT subjects', async () => {
    mockDb.getFirstAsync.mockResolvedValue({ user_version: 0 });
    await getDatabase();

    const execCalls = mockDb.execAsync.mock.calls.map((c: any[]) => c[0] as string);
    const hasCreateTable = execCalls.some((sql: string) => sql.includes('CREATE TABLE'));
    const hasInsertSubject = execCalls.some((sql: string) => sql.includes('INSERT') && sql.includes('subjects'));
    expect(hasCreateTable).toBe(true);
    expect(hasInsertSubject).toBe(true);
  });

  test('v1 建表后设置 user_version = 6', async () => {
    mockDb.getFirstAsync.mockResolvedValue({ user_version: 0 });
    await getDatabase();

    const execCalls = mockDb.execAsync.mock.calls.map((c: any[]) => c[0] as string);
    const hasVersionSet = execCalls.some((sql: string) => sql.includes('PRAGMA user_version = 6'));
    expect(hasVersionSet).toBe(true);
  });
});
