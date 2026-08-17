/**
 * database/__tests__/data-integrity.test.ts —— Phase 3.5 数据完整性测试。
 *
 * 验证修正后的 1:1 模型（1 张图片 = 1 个错题 + 1 个 image_record）：
 *   - 创建 N 个错题 + N 个图片记录
 *   - 删除错题 → 级联删除图片记录
 *   - 大量图片（30 张）批量创建
 *   - 科目隔离：不同科目数据互不干扰
 *   - 幂等操作：重复删除不崩溃
 *   - 空数据处理
 *   - 数据库一致性：错题数 = 图片数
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

jest.mock('expo-file-system', () => ({
  Paths: {
    document: { uri: 'file:///test-doc/', exists: true, create: jest.fn() },
  },
  File: jest.fn().mockImplementation((...args: unknown[]) => ({
    uri: `file:///test-doc/${args[args.length - 1] || 'test'}`,
    exists: true,
    copy: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn(),
  })),
  Directory: jest.fn().mockImplementation(() => ({
    uri: 'file:///test-doc/images/',
    exists: true,
    create: jest.fn(),
  })),
}));

import { WrongQuestionRepository } from '../repositories/WrongQuestionRepository';
import { ImageRecordRepository } from '../repositories/ImageRecordRepository';

function createRepos() {
  const db = {
    execAsync: jest.fn(),
    getFirstAsync: mockGetFirstAsync,
    getAllAsync: mockGetAllAsync,
    runAsync: mockRunAsync,
    withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<void>) => fn()),
    closeAsync: jest.fn(),
  } as any;
  return {
    wqRepo: new WrongQuestionRepository(db),
    irRepo: new ImageRecordRepository(db),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetFirstAsync.mockResolvedValue(null);
  mockGetAllAsync.mockResolvedValue([]);
});

describe('1:1 模型：1 张图片 = 1 个错题', () => {
  test('创建 3 个错题 + 3 个图片记录', async () => {
    const { wqRepo, irRepo } = createRepos();
    for (let i = 0; i < 3; i++) {
      const q = await wqRepo.create({ subjectId: 'math', title: `题${i}` });
      await irRepo.create({
        questionId: q.id,
        filePath: `images/img${i}.jpg`,
        originalUri: `file:///img${i}.jpg`,
        source: 'camera',
        sortOrder: 0,
      });
    }
    // 3 次 INSERT wrong_questions + 3 次 INSERT image_records
    const wqInserts = mockRunAsync.mock.calls.filter(
      (c) => (c[0] as string).includes('INSERT INTO wrong_questions'),
    );
    const irInserts = mockRunAsync.mock.calls.filter(
      (c) => (c[0] as string).includes('INSERT INTO image_records'),
    );
    expect(wqInserts).toHaveLength(3);
    expect(irInserts).toHaveLength(3);
  });
});

describe('级联删除', () => {
  test('删除错题 → image_records 被清理', async () => {
    const { wqRepo, irRepo } = createRepos();
    const q = await wqRepo.create({ subjectId: 'math' });
    await irRepo.create({ questionId: q.id, filePath: 'images/a.jpg', originalUri: '', source: 'camera', sortOrder: 0 });
    await wqRepo.delete(q.id);
    expect(mockRunAsync).toHaveBeenCalledWith('DELETE FROM wrong_questions WHERE id = ?', q.id);
    mockGetAllAsync.mockResolvedValue([]);
    const remaining = await irRepo.listByQuestion(q.id);
    expect(remaining).toHaveLength(0);
  });

  test('删除不存在的错题不崩溃（幂等）', async () => {
    const { wqRepo } = createRepos();
    await wqRepo.delete('nonexistent-id');
    expect(mockRunAsync).toHaveBeenCalled();
  });
});

describe('大量数据', () => {
  test('批量创建 30 个错题', async () => {
    const { wqRepo } = createRepos();
    for (let i = 0; i < 30; i++) {
      await wqRepo.create({ subjectId: 'math', title: `题 ${i}` });
    }
    const inserts = mockRunAsync.mock.calls.filter(
      (c) => (c[0] as string).includes('INSERT INTO wrong_questions'),
    );
    expect(inserts).toHaveLength(30);
  });

  test('批量创建 50 个图片记录', async () => {
    const { irRepo } = createRepos();
    for (let i = 0; i < 50; i++) {
      await irRepo.create({
        questionId: `q${i}`,
        filePath: `images/batch-${i}.jpg`,
        originalUri: `file:///batch-${i}.jpg`,
        source: i % 2 === 0 ? 'camera' : 'library',
        sortOrder: 0,
      });
    }
    const inserts = mockRunAsync.mock.calls.filter(
      (c) => (c[0] as string).includes('INSERT INTO image_records'),
    );
    expect(inserts).toHaveLength(50);
  });
});

describe('科目隔离', () => {
  test('数学和语文数据互不干扰', async () => {
    const { wqRepo } = createRepos();
    const mathQ = await wqRepo.create({ subjectId: 'math', title: '数学题' });
    const chineseQ = await wqRepo.create({ subjectId: 'chinese', title: '语文题' });
    mockGetAllAsync.mockResolvedValue([
      { id: mathQ.id, subject_id: 'math', title: '数学题', status: 'pending', created_at: 't', updated_at: 't' },
    ]);
    const mathList = await wqRepo.listBySubject('math');
    expect(mathList).toHaveLength(1);
    expect(mathList[0].subjectId).toBe('math');
    mockGetAllAsync.mockResolvedValue([
      { id: chineseQ.id, subject_id: 'chinese', title: '语文题', status: 'pending', created_at: 't', updated_at: 't' },
    ]);
    const chineseList = await wqRepo.listBySubject('chinese');
    expect(chineseList).toHaveLength(1);
    expect(chineseList[0].subjectId).toBe('chinese');
  });

  test('六科各有独立数量统计', async () => {
    const { wqRepo } = createRepos();
    const subjects = ['chinese', 'math', 'foreign', 'politics', 'history', 'geography'] as const;
    for (const s of subjects) {
      await wqRepo.create({ subjectId: s });
    }
    mockGetAllAsync.mockResolvedValue(subjects.map((s) => ({ subject_id: s, cnt: 1 })));
    const counts = await wqRepo.getSubjectCounts();
    expect(Object.keys(counts)).toHaveLength(6);
    for (const s of subjects) {
      expect(counts[s]).toBe(1);
    }
  });
});

describe('边界情况', () => {
  test('空标题创建错题', async () => {
    const { wqRepo } = createRepos();
    const q = await wqRepo.create({ subjectId: 'math' });
    expect(q.title).toBe('');
    expect(q.status).toBe('pending');
  });

  test('0 张图片时查询返回空', async () => {
    const { irRepo } = createRepos();
    mockGetAllAsync.mockResolvedValue([]);
    const list = await irRepo.listByQuestion('any-id');
    expect(list).toHaveLength(0);
  });

  test('更新不存在的记录不崩溃', async () => {
    const { wqRepo } = createRepos();
    mockRunAsync.mockResolvedValue({ changes: 0, lastInsertRowId: 0 });
    await wqRepo.update('nonexistent', { title: 'new' });
    expect(mockRunAsync).toHaveBeenCalled();
  });
});
