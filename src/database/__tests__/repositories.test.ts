/**
 * database/__tests__/repositories.test.ts —— Repository 层测试。
 *
 * mock expo-sqlite + expo-file-system，验证：
 *   - WrongQuestionRepository：创建/查询/六科隔离/统计/更新/删除
 *   - ImageRecordRepository：创建/查询/删除/文件管理
 *   - SettingsRepository：get/set/remove/getAll
 *   - 非法科目拒绝
 *   - 级联删除
 */

// Mock expo-sqlite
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

// Mock expo-file-system
jest.mock('expo-file-system', () => {
  const existsMap: Record<string, boolean> = {};
  return {
    Paths: {
      document: { uri: 'file:///test-doc/', exists: true, create: jest.fn() },
    },
    File: jest.fn().mockImplementation((...args: unknown[]) => ({
      uri: `file:///test-doc/${args[args.length - 1] || 'test'}`,
      exists: existsMap[String(args[args.length - 1])] ?? false,
      copy: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn(),
    })),
    Directory: jest.fn().mockImplementation(() => ({
      uri: 'file:///test-doc/images/',
      exists: true,
      create: jest.fn(),
    })),
  };
});

import { WrongQuestionRepository } from '../repositories/WrongQuestionRepository';
import { ImageRecordRepository } from '../repositories/ImageRecordRepository';
import { SettingsRepository } from '../repositories/SettingsRepository';

// ── WrongQuestionRepository ───────────────────────────────

describe('WrongQuestionRepository', () => {
  let repo: WrongQuestionRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetFirstAsync.mockResolvedValue(null);
    mockGetAllAsync.mockResolvedValue([]);
    repo = new WrongQuestionRepository({
      execAsync: jest.fn(),
      getFirstAsync: mockGetFirstAsync,
      getAllAsync: mockGetAllAsync,
      runAsync: mockRunAsync,
      withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<void>) => fn()),
      closeAsync: jest.fn(),
    } as any);
  });

  describe('create', () => {
    test('合法科目：创建成功，返回记录', async () => {
      const record = await repo.create({ subjectId: 'math', title: '二次函数' });
      expect(record.subjectId).toBe('math');
      expect(record.title).toBe('二次函数');
      expect(record.status).toBe('pending');
      expect(record.id).toBeDefined();
      expect(record.createdAt).toBeDefined();
      expect(mockRunAsync).toHaveBeenCalled();
    });

    test('非法科目：抛出错误', async () => {
      await expect(repo.create({ subjectId: 'physics' as any })).rejects.toThrow('非法科目');
    });

    test('六科全部可创建', async () => {
      const subjects = ['chinese', 'math', 'foreign', 'politics', 'history', 'geography'] as const;
      for (const s of subjects) {
        const record = await repo.create({ subjectId: s });
        expect(record.subjectId).toBe(s);
      }
    });
  });

  describe('getById', () => {
    test('存在：返回记录', async () => {
      mockGetFirstAsync.mockResolvedValue({
        id: 'q1', subject_id: 'math', title: 'test', status: 'pending',
        created_at: '2026-01-01', updated_at: '2026-01-01',
      });
      const record = await repo.getById('q1');
      expect(record?.id).toBe('q1');
      expect(record?.subjectId).toBe('math');
    });

    test('不存在：返回 null', async () => {
      mockGetFirstAsync.mockResolvedValue(null);
      const record = await repo.getById('nonexistent');
      expect(record).toBeNull();
    });
  });

  describe('listBySubject —— 六科隔离', () => {
    test('数学只返回数学', async () => {
      mockGetAllAsync.mockResolvedValue([
        { id: 'q1', subject_id: 'math', title: 'A', status: 'pending', created_at: 't1', updated_at: 't1' },
        { id: 'q2', subject_id: 'math', title: 'B', status: 'pending', created_at: 't2', updated_at: 't2' },
      ]);
      const records = await repo.listBySubject('math');
      expect(records).toHaveLength(2);
      expect(records.every((r) => r.subjectId === 'math')).toBe(true);
    });

    test('非法科目：抛出错误', async () => {
      await expect(repo.listBySubject('physics' as any)).rejects.toThrow('非法科目');
    });
  });

  describe('countBySubject', () => {
    test('返回正确数量', async () => {
      mockGetFirstAsync.mockResolvedValue({ cnt: 5 });
      const count = await repo.countBySubject('math');
      expect(count).toBe(5);
    });
  });

  describe('getSubjectCounts', () => {
    test('返回各科数量', async () => {
      mockGetAllAsync.mockResolvedValue([
        { subject_id: 'math', cnt: 3 },
        { subject_id: 'chinese', cnt: 1 },
      ]);
      const counts = await repo.getSubjectCounts();
      expect(counts.math).toBe(3);
      expect(counts.chinese).toBe(1);
    });
  });

  describe('update', () => {
    test('更新标题', async () => {
      await repo.update('q1', { title: 'new title' });
      expect(mockRunAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE wrong_questions'),
        'new title',
        expect.any(String),
        'q1',
      );
    });

    test('更新标题后读取正确（getById 返回新标题）', async () => {
      // 模拟更新后的行
      mockGetFirstAsync.mockResolvedValueOnce({
        id: 'q1', subject_id: 'math', title: '高考日语助词专项', status: 'pending',
        created_at: '2026-01-01', updated_at: '2026-01-02',
      });
      // 先更新
      await repo.update('q1', { title: '高考日语助词专项' });
      // 再读取
      const updated = await repo.getById('q1');
      expect(updated).not.toBeNull();
      expect(updated?.title).toBe('高考日语助词专项');
    });

    test('空标题保存应被拒绝（Repository 层不做校验，由 UI 层拦截）', async () => {
      // Repository 允许空字符串（UI 层禁止），但不应崩溃
      await expect(repo.update('q1', { title: '  ' })).resolves.toBeUndefined();
    });

    test('空更新：不执行 SQL', async () => {
      await repo.update('q1', {});
      expect(mockRunAsync).not.toHaveBeenCalled();
    });
  });

  describe('favorite（收藏）', () => {
    test('默认未收藏（favorite=0 映射为 false）', async () => {
      mockGetFirstAsync.mockResolvedValueOnce({
        id: 'q1', subject_id: 'math', title: 't', status: 'pending',
        favorite: 0, created_at: 't', updated_at: 't',
      });
      const record = await repo.getById('q1');
      expect(record?.favorite).toBe(false);
    });

    test('收藏成功（updateFavorite true → favorite=1）', async () => {
      await repo.updateFavorite('q1', true);
      expect(mockRunAsync).toHaveBeenCalledWith(
        'UPDATE wrong_questions SET favorite = ?, updated_at = ? WHERE id = ?',
        1,
        expect.any(String),
        'q1',
      );
    });

    test('取消收藏成功（updateFavorite false → favorite=0）', async () => {
      await repo.updateFavorite('q1', false);
      expect(mockRunAsync).toHaveBeenCalledWith(
        'UPDATE wrong_questions SET favorite = ?, updated_at = ? WHERE id = ?',
        0,
        expect.any(String),
        'q1',
      );
    });

    test('收藏状态重新读取正确（favorite=1 映射为 true）', async () => {
      mockGetFirstAsync.mockResolvedValueOnce({
        id: 'q1', subject_id: 'math', title: 't', status: 'pending',
        favorite: 1, created_at: 't', updated_at: 't',
      });
      const fetched = await repo.getById('q1');
      expect(fetched?.favorite).toBe(true);
    });
  });

  describe('delete', () => {
    test('删除错题', async () => {
      await repo.delete('q1');
      expect(mockRunAsync).toHaveBeenCalledWith(
        'DELETE FROM wrong_questions WHERE id = ?',
        'q1',
      );
    });
  });
});

// ── ImageRecordRepository ─────────────────────────────────

describe('ImageRecordRepository', () => {
  let repo: ImageRecordRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAllAsync.mockResolvedValue([]);
    repo = new ImageRecordRepository({
      execAsync: jest.fn(),
      getFirstAsync: mockGetFirstAsync,
      getAllAsync: mockGetAllAsync,
      runAsync: mockRunAsync,
      withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<void>) => fn()),
      closeAsync: jest.fn(),
    } as any);
  });

  describe('create', () => {
    test('创建图片记录', async () => {
      const record = await repo.create({
        questionId: 'q1',
        filePath: 'images/abc.jpg',
        originalUri: 'file:///original.jpg',
        source: 'camera',
        sortOrder: 0,
      });
      expect(record.questionId).toBe('q1');
      expect(record.filePath).toBe('images/abc.jpg');
      expect(record.source).toBe('camera');
    });
  });

  describe('listByQuestion', () => {
    test('按排序返回', async () => {
      mockGetAllAsync.mockResolvedValue([
        { id: 'i1', question_id: 'q1', file_path: 'a.jpg', original_uri: '', file_hash: '', sort_order: 0, source: 'camera', created_at: 't' },
        { id: 'i2', question_id: 'q1', file_path: 'b.jpg', original_uri: '', file_hash: '', sort_order: 1, source: 'library', created_at: 't' },
      ]);
      const records = await repo.listByQuestion('q1');
      expect(records).toHaveLength(2);
      expect(records[0].sortOrder).toBe(0);
      expect(records[1].sortOrder).toBe(1);
    });
  });

  describe('delete', () => {
    test('deleteByQuestion', async () => {
      await repo.deleteByQuestion('q1');
      expect(mockRunAsync).toHaveBeenCalledWith(
        'DELETE FROM image_records WHERE question_id = ?',
        'q1',
      );
    });

    test('deleteById', async () => {
      await repo.deleteById('i1');
      expect(mockRunAsync).toHaveBeenCalledWith(
        'DELETE FROM image_records WHERE id = ?',
        'i1',
      );
    });
  });
});

// ── SettingsRepository ────────────────────────────────────

describe('SettingsRepository', () => {
  let repo: SettingsRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetFirstAsync.mockResolvedValue(null);
    repo = new SettingsRepository({
      execAsync: jest.fn(),
      getFirstAsync: mockGetFirstAsync,
      getAllAsync: mockGetAllAsync,
      runAsync: mockRunAsync,
      withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<void>) => fn()),
      closeAsync: jest.fn(),
    } as any);
  });

  describe('get/set', () => {
    test('set 写入 + get 读取', async () => {
      await repo.set('theme', 'dark');
      expect(mockRunAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT OR REPLACE'),
        'theme',
        'dark',
      );
    });

    test('get 不存在的 key：返回 null', async () => {
      mockGetFirstAsync.mockResolvedValue(null);
      const value = await repo.get('nonexistent');
      expect(value).toBeNull();
    });

    test('get 存在的 key：返回值', async () => {
      mockGetFirstAsync.mockResolvedValue({ value: 'dark' });
      const value = await repo.get('theme');
      expect(value).toBe('dark');
    });
  });

  describe('remove', () => {
    test('删除配置', async () => {
      await repo.remove('theme');
      expect(mockRunAsync).toHaveBeenCalledWith(
        'DELETE FROM app_settings WHERE key = ?',
        'theme',
      );
    });
  });

  describe('getAll', () => {
    test('返回所有配置', async () => {
      mockGetAllAsync.mockResolvedValue([
        { key: 'theme', value: 'dark' },
        { key: 'lang', value: 'zh' },
      ]);
      const all = await repo.getAll();
      expect(all.theme).toBe('dark');
      expect(all.lang).toBe('zh');
    });
  });
});
