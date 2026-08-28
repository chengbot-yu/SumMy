/**
 * database/__tests__/paper-repository.test.ts —— 组卷数据访问层测试（Phase 9.2）。
 *
 * 覆盖：
 *   - PaperRepository：创建 / 读取 / 列表 / 删除（含 config JSON 安全解析）
 *   - PaperQuestionRepository：保存 / snapshot / 批量 / 按试卷读取
 *   - MistakeSelectionRepository：按科目（difficulty 筛选）/ 批量 / 素材安全解析
 *   - 旧数据 JSON 兼容 / 异常数据不崩溃 / 六科隔离
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import { PaperRepository } from '../repositories/PaperRepository';
import { PaperQuestionRepository } from '../repositories/PaperQuestionRepository';
import {
  MistakeSelectionRepository,
  extractQuestionMaterial,
  safeParseJson,
  safeOptions,
} from '../repositories/MistakeSelectionRepository';
import type { PaperRow, PaperQuestionRow, WrongQuestionRow } from '../types';

function createMockDb() {
  return {
    runAsync: jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 0 }),
    getFirstAsync: jest.fn().mockResolvedValue(null),
    getAllAsync: jest.fn().mockResolvedValue([]),
    execAsync: jest.fn().mockResolvedValue(undefined),
    withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<void>) => { await fn(); }),
    closeAsync: jest.fn().mockResolvedValue(undefined),
  };
}

function makePaperRow(overrides: Partial<PaperRow> = {}): PaperRow {
  return {
    id: 'p-1', title: '数学错题卷', subject_id: 'math', question_count: 2,
    config: JSON.stringify({ subject: 'math', questionCount: 2 }),
    status: 'completed',
    created_at: '2026-08-20T00:00:00.000Z', updated_at: '2026-08-20T00:00:00.000Z',
    ...overrides,
  };
}

function makePQRow(overrides: Partial<PaperQuestionRow> = {}): PaperQuestionRow {
  return {
    id: 'pq-1', paper_id: 'p-1', wrong_question_id: 'wq-1', sort_order: 0,
    snapshot: JSON.stringify({ questionText: '题干', answer: '答案', knowledgePoints: ['x'], difficulty: 0.5 }),
    created_at: '2026-08-20T00:00:00.000Z',
    ...overrides,
  };
}

function makeWrongRow(overrides: Partial<WrongQuestionRow> = {}): WrongQuestionRow {
  return {
    id: 'wq-1', subject_id: 'math', title: '错题', status: 'completed',
    vision_status: 'completed', vision_provider: 'qwen', vision_model: 'm', extracted_text: '', ocr_confidence: 0.9,
    vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }),
    analysis_status: 'completed', analysis_provider: 'deepseek', analysis_model: 'd',
    analysis_result: '{}', knowledge_points: '["二次函数"]', error_reason: '', difficulty: 0.6,
    user_answer: '', correct_answer: 'x=2', analysis: '', chapter: '', favorite: 0,
    created_at: '2026-08-20T00:00:00.000Z', updated_at: '2026-08-20T00:00:00.000Z',
    ...overrides,
  };
}

describe('PaperRepository —— 试卷 Repository', () => {
  let db: ReturnType<typeof createMockDb>;
  let repo: PaperRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    db = createMockDb();
    repo = new PaperRepository(db as unknown as SQLiteDatabase);
  });

  test('1. 创建试卷：INSERT 全部字段 + 返回记录', async () => {
    const rec = await repo.createPaper({
      title: '数学错题卷',
      subjectId: 'math',
      config: { subject: 'math', difficulty: [0.3, 0.8], knowledgePoints: ['二次函数'], questionCount: 10 },
    });

    expect(db.runAsync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO papers'),
      expect.any(String), '数学错题卷', 'math', expect.any(String), 'draft', expect.any(String), expect.any(String),
    );
    expect(rec.id).toBeTruthy();
    expect(rec.title).toBe('数学错题卷');
    expect(rec.subjectId).toBe('math');
    expect(rec.status).toBe('draft');
    expect(rec.questionCount).toBe(0);
    expect(rec.config).toEqual({ subject: 'math', difficulty: [0.3, 0.8], knowledgePoints: ['二次函数'], questionCount: 10 });
  });

  test('2. 按 ID 读取试卷：config JSON 安全解析', async () => {
    db.getFirstAsync.mockResolvedValue(makePaperRow());
    const rec = await repo.getPaperById('p-1');
    expect(rec).not.toBeNull();
    expect(rec!.title).toBe('数学错题卷');
    expect(rec!.config).toEqual({ subject: 'math', questionCount: 2 });
    expect(rec!.status).toBe('completed');
  });

  test('2b. 读取不存在 → null；列表按创建时间倒序', async () => {
    expect(await repo.getPaperById('nope')).toBeNull();

    db.getAllAsync.mockResolvedValue([makePaperRow({ id: 'p-2', created_at: '2026-08-21T00:00:00.000Z' }), makePaperRow()]);
    const list = await repo.listPapers();
    expect(db.getAllAsync).toHaveBeenCalledWith(expect.stringContaining('ORDER BY created_at DESC'));
    expect(list).toHaveLength(2);
  });

  test('删除试卷（级联由 DB 处理）', async () => {
    await repo.deletePaper('p-1');
    expect(db.runAsync).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM papers'), 'p-1');
  });

  test('创建试卷非法科目 → 抛错（六科隔离）', async () => {
    await expect(repo.createPaper({ title: 'x', subjectId: 'physics' as never })).rejects.toThrow('非法科目');
  });
});

describe('PaperQuestionRepository —— 试卷题目 Repository', () => {
  let db: ReturnType<typeof createMockDb>;
  let repo: PaperQuestionRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    db = createMockDb();
    repo = new PaperQuestionRepository(db as unknown as SQLiteDatabase);
  });

  test('3. 保存单题：INSERT 含 sort_order + snapshot JSON', async () => {
    const rec = await repo.addQuestion({
      paperId: 'p-1',
      wrongQuestionId: 'wq-1',
      sortOrder: 2,
      snapshot: { questionText: '题干', options: [{ label: 'A', text: '1' }], image: 'images/a.jpg', answer: 'A', knowledgePoints: ['k'], difficulty: 0.5 },
    });

    expect(db.runAsync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO paper_questions'),
      expect.any(String), 'p-1', 'wq-1', 2, expect.any(String), expect.any(String),
    );
    const sqlArg = (db.runAsync.mock.calls[0][0] as string);
    expect(sqlArg).toContain('sort_order');
    expect(sqlArg).toContain('snapshot');
    expect(rec.sortOrder).toBe(2);
  });

  test('4. snapshot 保存：传入快照被 JSON.stringify 入库且可反解', async () => {
    const snapshot = { questionText: '求 f(x)=x²-4x+3 的最小值', options: [], image: 'images/q.jpg', answer: 'x=2', knowledgePoints: ['二次函数最值'], difficulty: 0.6 };
    await repo.addQuestion({ paperId: 'p-1', wrongQuestionId: 'wq-1', snapshot });

    const stored = db.runAsync.mock.calls[0][5] as string; // [sql, id, paperId, wrongQuestionId, sortOrder, snapshot, createdAt]
    expect(typeof stored).toBe('string');
    expect(JSON.parse(stored)).toEqual(snapshot);
  });

  test('5. 批量保存 + 按试卷读取（sort_order 排序 + snapshot 解析）', async () => {
    await repo.addQuestions('p-1', [
      { wrongQuestionId: 'wq-1', snapshot: { questionText: '第一题' } },
      { wrongQuestionId: 'wq-2', snapshot: { questionText: '第二题' } },
    ]);
    // 两次 INSERT，sort_order 自动 0/1（参数：[sql, id, paperId, wrongQuestionId, sortOrder, ...]）
    expect(db.runAsync).toHaveBeenCalledTimes(2);
    expect(db.runAsync.mock.calls[0][4]).toBe(0);
    expect(db.runAsync.mock.calls[1][4]).toBe(1);

    db.getAllAsync.mockResolvedValue([makePQRow({ sort_order: 1, wrong_question_id: 'wq-2' }), makePQRow({ id: 'pq-2', sort_order: 0, wrong_question_id: 'wq-1' })]);
    const rows = await repo.getQuestionsByPaperId('p-1');
    expect(db.getAllAsync).toHaveBeenCalledWith(expect.stringContaining('ORDER BY sort_order ASC'), 'p-1');
    expect(rows).toHaveLength(2);
    expect(rows[0].snapshot.knowledgePoints).toEqual(['x']);
  });

  test('批量删除（按试卷）', async () => {
    await repo.deleteQuestions('p-1');
    expect(db.runAsync).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM paper_questions WHERE paper_id'), 'p-1');
  });

  test('异常 snapshot JSON → 安全空快照（不崩溃）', async () => {
    db.getAllAsync.mockResolvedValue([makePQRow({ snapshot: 'not-json{{{' })]);
    const rows = await repo.getQuestionsByPaperId('p-1');
    expect(rows[0].snapshot).toEqual({ questionText: '', options: [], image: null, answer: '', knowledgePoints: [], difficulty: 0 });
  });
});

describe('MistakeSelectionRepository —— 错题素材读取', () => {
  let db: ReturnType<typeof createMockDb>;
  let repo: MistakeSelectionRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    db = createMockDb();
    repo = new MistakeSelectionRepository(db as unknown as SQLiteDatabase);
  });

  test('按科目查询：SQL 含科目约束（六科隔离）', async () => {
    db.getAllAsync.mockResolvedValue([makeWrongRow()]);
    const rows = await repo.listRawBySubject('math');
    expect(db.getAllAsync).toHaveBeenCalledWith(expect.stringContaining('WHERE subject_id = ?'), 'math');
    expect(rows).toHaveLength(1);
  });

  test('按科目 + difficulty 区间筛选', async () => {
    await repo.listRawBySubject('math', { difficultyMin: 0.3, difficultyMax: 0.8 });
    const sql = db.getAllAsync.mock.calls[0][0] as string;
    const args = db.getAllAsync.mock.calls[0].slice(1) as unknown[];
    expect(sql).toContain('difficulty >= ?');
    expect(sql).toContain('difficulty <= ?');
    expect(args).toEqual(['math', 0.3, 0.8]);
  });

  test('非法科目 → 抛错（六科隔离）', async () => {
    await expect(repo.listRawBySubject('nonsense' as never)).rejects.toThrow('非法科目');
  });

  test('批量查询：IN 列表去重，空列表返回空', async () => {
    db.getAllAsync.mockResolvedValue([makeWrongRow()]);
    const rows = await repo.listRawByIds(['wq-1', 'wq-1', 'wq-2']);
    const sql = db.getAllAsync.mock.calls[0][0] as string;
    expect(sql).toContain('IN (?, ?)');
    expect(rows).toHaveLength(1);

    expect(await repo.listRawByIds([])).toEqual([]);
  });

  test('6. 旧错题 JSON 兼容：无 vision_result → 回退 extracted_text + 不崩溃', () => {
    const row = makeWrongRow({ vision_result: '', extracted_text: '旧数据题干文本' });
    const material = extractQuestionMaterial(row);
    expect(material.hasVisionResult).toBe(false);
    expect(material.questionText).toBe('旧数据题干文本');
    expect(material.knowledgePoints).toEqual(['二次函数']); // 独立列仍可用
  });

  test('7. 异常数据不崩溃：vision_result 非法 JSON → 安全空值', () => {
    const material = extractQuestionMaterial(makeWrongRow({ vision_result: 'not-json{{{', knowledge_points: 'bad' }));
    expect(material.hasVisionResult).toBe(false);
    expect(material.questionText).toBe('');   // 无 extracted_text 回退时为空
    expect(material.knowledgePoints).toEqual([]);
    expect(material.images).toEqual([]);
  });

  test('7b. 多题 questions 数组安全提取', () => {
    const row = makeWrongRow({
      vision_result: JSON.stringify({
        questionText: '', options: [], questionType: 'reading',
        questions: [
          { questionText: '第41题', options: [{ label: 'A', text: 'x' }], studentAnswer: 'B' },
          { questionText: '第42题', options: [], studentAnswer: null },
        ],
      }),
    });
    const material = extractQuestionMaterial(row);
    expect(material.visionQuestions).toHaveLength(2);
    expect(material.visionQuestions![0].questionText).toBe('第41题');
    expect(material.visionQuestions![0].options[0].label).toBe('A');
  });

  test('7c. 图片缺失 → images 空数组（安全）', () => {
    const material = extractQuestionMaterial(makeWrongRow(), []);
    expect(material.images).toEqual([]);
    const withImg = extractQuestionMaterial(makeWrongRow(), ['images/a.jpg']);
    expect(withImg.images).toEqual(['images/a.jpg']);
  });

  test('8. 素材提取：vision_result 正常时完整解析', () => {
    const material = extractQuestionMaterial(makeWrongRow());
    expect(material.hasVisionResult).toBe(true);
    expect(material.questionText).toBe('求最小值');
    expect(material.questionType).toBe('calculation');
    expect(material.correctAnswer).toBe('x=2');
    expect(material.difficulty).toBe(0.6);
  });

  test('safeParseJson：空/非法 → null，合法 → 对象', () => {
    expect(safeParseJson('')).toBeNull();
    expect(safeParseJson('bad{{')).toBeNull();
    expect(safeParseJson(JSON.stringify({ a: 1 }))).toEqual({ a: 1 });
  });

  test('safeOptions 兼容 string[] 与字符串选项', () => {
    expect(safeOptions(['A. 甲', 'B. 乙'])).toEqual([
      { label: 'A', text: '甲' },
      { label: 'B', text: '乙' },
    ]);
    expect(safeOptions('A. 甲\nB. 乙')).toEqual([
      { label: 'A', text: '甲' },
      { label: 'B', text: '乙' },
    ]);
  });

  test('studentAnswer 与 correctAnswer 独立保留', () => {
    const row = makeWrongRow({
      vision_result: JSON.stringify({
        questionText: '题干', options: [], studentAnswer: 'B', correctAnswer: 'C', questionType: 'choice',
      }),
    });
    const material = extractQuestionMaterial(row);
    // material 当前不暴露 studentAnswer，但 correctAnswer 必须来自 correctAnswer 而不是 studentAnswer
    expect(material.correctAnswer).toBe('C');
    expect(material.correctAnswer).not.toBe('B');
  });
});
