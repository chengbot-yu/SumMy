/**
 * features/paper/__tests__/paperGenerator.test.ts —— 规则组卷引擎测试（Phase 9.3）。
 *
 * 覆盖（任务要求 10 项）：
 *   1. 数学组卷不混入其他科目
 *   2. questionIds 优先
 *   3. 数量限制
 *   4. 难度筛选
 *   5. 最近排序
 *   6. random 排序存在
 *   7. JSON 异常题跳过
 *   8. 空候选处理
 *   9. snapshot 正确保存
 *   10. 创建失败回滚
 * 附加：非法科目 / questionCount 校验 / 去重
 */

// mock expo-sqlite：本套件通过依赖注入测试，不访问真实数据库；
// 且避免 jest 环境加载 expo-sqlite 的原生依赖链（expo-asset）。
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue({}),
}));

jest.mock('../../../ai/localAiClient', () => ({
  generateQuestionWithProvider: jest.fn(),
}));

jest.mock('../../../ai/providerStorage', () => ({
  getLocalProviderById: jest.fn().mockResolvedValue({ id: 'p1', name: 'Provider', baseUrl: 'https://example.com', apiKey: 'key', models: ['model-1'] }),
}));

import { generateQuestionWithProvider } from '../../../ai/localAiClient';
import type { SQLiteDatabase } from 'expo-sqlite';
import { generatePaper, PaperGenerationError, type PaperGeneratorDeps } from '../paperGenerator';import type { MistakeSelectionRepository } from '../../../database/repositories/MistakeSelectionRepository';
import type { PaperRepository, PaperRecord } from '../../../database/repositories/PaperRepository';
import type { PaperQuestionRepository } from '../../../database/repositories/PaperQuestionRepository';
import type { ImageRecordRepository } from '../../../database/repositories/ImageRecordRepository';
import type { WrongQuestionRow } from '../../../database/types';

function makeWrongRow(overrides: Partial<WrongQuestionRow> = {}): WrongQuestionRow {
  return {
    id: 'wq-1', subject_id: 'math', title: '错题', status: 'completed',
    vision_status: 'completed', vision_provider: 'qwen', vision_model: 'm', extracted_text: '', ocr_confidence: 0.9,
    vision_result: JSON.stringify({ questionText: '求最小值', options: [{ label: 'A', text: 'x=1' }], questionType: 'calculation', correctAnswer: 'x=2' }),
    analysis_status: 'completed', analysis_provider: 'deepseek', analysis_model: 'd',
    analysis_result: '{}', knowledge_points: '["二次函数"]', error_reason: '', difficulty: 0.6,
    user_answer: '', correct_answer: 'x=2', analysis: '', chapter: '', favorite: 0,
    created_at: '2026-08-20T00:00:00.000Z', updated_at: '2026-08-20T00:00:00.000Z',
    ...overrides,
  };
}

function makePaperRecord(overrides: Partial<PaperRecord> = {}): PaperRecord {
  return {
    id: 'p-1', title: '数学错题卷', subjectId: 'math', questionCount: 0,
    config: {}, status: 'completed',
    createdAt: '2026-08-20T00:00:00.000Z', updatedAt: '2026-08-20T00:00:00.000Z',
    ...overrides,
  };
}

function makeDeps(overrides: Partial<{
  rowsByIds: WrongQuestionRow[];
  rowsBySubject: WrongQuestionRow[];
  imagesByQuestion: Record<string, string[]>;
  createPaperError?: Error;
}> = {}): { deps: PaperGeneratorDeps; paperRepo: PaperRepository; paperQuestionRepo: PaperQuestionRepository; db: SQLiteDatabase } {
  const db = {
    withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<unknown>) => {
      if (overrides.createPaperError) throw overrides.createPaperError;
      return fn();
    }),
    getFirstAsync: jest.fn().mockImplementation(async (sql: string, key: string) => {
      if (key === 'ai_selected_provider_id') return { value: 'p1' };
      if (key === 'ai_exam_model') return { value: 'exam-model' };
      if (key === 'ai_analysis_model') return { value: 'qwen3.7-max' };
      if (key === 'ai_selected_model') return { value: 'qwen3.7-max' };
      return null;
    }),
  } as unknown as SQLiteDatabase;

  const selectionRepo = {
    listRawByIds: jest.fn().mockResolvedValue(overrides.rowsByIds ?? []),
    listRawBySubject: jest.fn().mockResolvedValue(overrides.rowsBySubject ?? []),
  } as unknown as MistakeSelectionRepository;

  const paperRepo = {
    createPaper: jest.fn().mockResolvedValue(makePaperRecord()),
    updateQuestionCount: jest.fn().mockResolvedValue(undefined),
  } as unknown as PaperRepository;

  const paperQuestionRepo = {
    addQuestions: jest.fn().mockResolvedValue([]),
    getQuestionsByPaperId: jest.fn().mockResolvedValue([]),
  } as unknown as PaperQuestionRepository;

  const imageRepo = {
    listByQuestion: jest.fn().mockImplementation(async (id: string) =>
      (overrides.imagesByQuestion?.[id] ?? []).map((filePath) => ({ filePath, id: `img-${id}`, questionId: id, originalUri: '', fileHash: '', sortOrder: 0, source: 'library', createdAt: '' })),
    ),
  } as unknown as ImageRecordRepository;

  return {
    deps: {
      db,
      selectionRepo,
      paperRepo,
      paperQuestionRepo,
      imageRepo,
    },
    paperRepo,
    paperQuestionRepo,
    db,
  };
}

describe('paperGenerator —— 规则组卷引擎', () => {
  test('1. 数学组卷不混入其他科目（questionIds 中跨科题被剔除）', async () => {
    const mathRow = makeWrongRow({ id: 'wq-math' });
    const chineseRow = makeWrongRow({ id: 'wq-chinese', subject_id: 'chinese' });
    const { deps, paperQuestionRepo } = makeDeps({ rowsByIds: [mathRow, chineseRow] });

    const result = await generatePaper({ subject: 'math', questionCount: 5, questionIds: ['wq-math', 'wq-chinese'] }, deps);

    const items = (paperQuestionRepo.addQuestions as jest.Mock).mock.calls[0][1] as Array<{ wrongQuestionId: string }>;
    expect(items.map((i) => i.wrongQuestionId)).toEqual(['wq-math']);
    expect(result.selectedCount).toBe(1);
  });

  test('2. questionIds 优先：指定题保证入选，不足从候选补充', async () => {
    const specified = makeWrongRow({ id: 'wq-spec', created_at: '2026-08-19T00:00:00.000Z' });
    const cand1 = makeWrongRow({ id: 'wq-c1', created_at: '2026-08-21T00:00:00.000Z' });
    const cand2 = makeWrongRow({ id: 'wq-c2', created_at: '2026-08-18T00:00:00.000Z' });
    const cand3 = makeWrongRow({ id: 'wq-c3', created_at: '2026-08-17T00:00:00.000Z' });
    const { deps, paperQuestionRepo } = makeDeps({
      rowsByIds: [specified],
      rowsBySubject: [cand1, cand2, cand3, makeWrongRow({ id: 'wq-spec' })], // 含重复 id 验证去重
    });

    const result = await generatePaper({ subject: 'math', questionCount: 3, questionIds: ['wq-spec'] }, deps);

    const items = (paperQuestionRepo.addQuestions as jest.Mock).mock.calls[0][1] as Array<{ wrongQuestionId: string }>;
    const ids = items.map((i) => i.wrongQuestionId);
    // 指定题保证入选（优先使用，不因排序被挤出）
    expect(ids).toContain('wq-spec');
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3); // 去重
    expect(result.selectedCount).toBe(3);
  });

  test('3. 数量限制：questionCount=2 最多生成 2 题', async () => {
    const rows = [1, 2, 3, 4, 5].map((n) => makeWrongRow({ id: `wq-${n}`, created_at: `2026-08-2${n}T00:00:00.000Z` }));
    const { deps, paperQuestionRepo } = makeDeps({ rowsBySubject: rows });

    const result = await generatePaper({ subject: 'math', questionCount: 2 }, deps);

    expect((paperQuestionRepo.addQuestions as jest.Mock).mock.calls[0][1]).toHaveLength(2);
    expect(result.selectedCount).toBe(2);
    expect(result.requestedCount).toBe(2);
  });

  test('4. 难度筛选：easy 只保留 difficulty < 0.4', async () => {
    const rows = [
      makeWrongRow({ id: 'easy-1', difficulty: 0.2 }),
      makeWrongRow({ id: 'mid-1', difficulty: 0.6 }),
      makeWrongRow({ id: 'hard-1', difficulty: 0.9 }),
    ];
    const { deps, paperQuestionRepo } = makeDeps({ rowsBySubject: rows });

    const result = await generatePaper({ subject: 'math', questionCount: 5, difficulty: 'easy' }, deps);

    const items = (paperQuestionRepo.addQuestions as jest.Mock).mock.calls[0][1] as Array<{ wrongQuestionId: string }>;
    expect(items.map((i) => i.wrongQuestionId)).toEqual(['easy-1']);
    expect(result.selectedCount).toBe(1);
  });

  test('5. 最近排序：recent 模式最新错题在前', async () => {
    const rows = [
      makeWrongRow({ id: 'old', created_at: '2026-08-01T00:00:00.000Z' }),
      makeWrongRow({ id: 'new', created_at: '2026-08-25T00:00:00.000Z' }),
      makeWrongRow({ id: 'mid', created_at: '2026-08-15T00:00:00.000Z' }),
    ];
    const { deps, paperQuestionRepo } = makeDeps({ rowsBySubject: rows });

    await generatePaper({ subject: 'math', questionCount: 5, sortMode: 'recent' }, deps);

    const items = (paperQuestionRepo.addQuestions as jest.Mock).mock.calls[0][1] as Array<{ wrongQuestionId: string }>;
    expect(items.map((i) => i.wrongQuestionId)).toEqual(['new', 'mid', 'old']);
  });

  test('6. random 排序存在：模式可运行、题目集合完整', async () => {
    const rows = [1, 2, 3, 4, 5].map((n) => makeWrongRow({ id: `wq-${n}` }));
    const { deps, paperQuestionRepo } = makeDeps({ rowsBySubject: rows });

    const result = await generatePaper({ subject: 'math', questionCount: 5, sortMode: 'random' }, deps);

    const items = (paperQuestionRepo.addQuestions as jest.Mock).mock.calls[0][1] as Array<{ wrongQuestionId: string }>;
    expect(items.map((i) => i.wrongQuestionId).sort()).toEqual(['wq-1', 'wq-2', 'wq-3', 'wq-4', 'wq-5']);
    expect(result.selectedCount).toBe(5);
  });

  test('7. JSON 异常题跳过：非法 vision_result 且无回退文本 → 不入选', async () => {
    const bad = makeWrongRow({ id: 'bad-1', vision_result: 'not-json{{{', extracted_text: '' });
    const good = makeWrongRow({ id: 'good-1' });
    const { deps, paperQuestionRepo } = makeDeps({ rowsBySubject: [bad, good] });

    const result = await generatePaper({ subject: 'math', questionCount: 5 }, deps);

    const items = (paperQuestionRepo.addQuestions as jest.Mock).mock.calls[0][1] as Array<{ wrongQuestionId: string }>;
    expect(items.map((i) => i.wrongQuestionId)).toEqual(['good-1']);
    expect(result.selectedCount).toBe(1);
  });

  test('8. 空候选处理：无可用错题 → 明确错误；候选不足 → 返回实际数量', async () => {
    // 无候选 → 明确错误（含科目名）
    const { deps: emptyDeps } = makeDeps({ rowsByIds: [], rowsBySubject: [] });
    await expect(generatePaper({ subject: 'math', questionCount: 3 }, emptyDeps)).rejects.toThrow(PaperGenerationError);
    await expect(generatePaper({ subject: 'math', questionCount: 3 }, emptyDeps)).rejects.toThrow(/无符合条件候选/);

    // 候选不足 → 返回实际数量，不报错
    const rows = [makeWrongRow({ id: 'only-1' })];
    const { deps: shortDeps, paperQuestionRepo: pqRepo } = makeDeps({ rowsBySubject: rows });
    const result = await generatePaper({ subject: 'math', questionCount: 10 }, shortDeps);
    expect(result.selectedCount).toBe(1);
    expect((pqRepo.addQuestions as jest.Mock).mock.calls[0][1]).toHaveLength(1);
  });

  test('9. snapshot 正确保存：含题干/选项/图片/答案/知识点/难度', async () => {
    const row = makeWrongRow({
      id: 'wq-snap',
      knowledge_points: '["二次函数最值"]',
      difficulty: 0.6,
    });
    const { deps, paperQuestionRepo } = makeDeps({
      rowsBySubject: [row],
      imagesByQuestion: { 'wq-snap': ['images/a.jpg'] },
    });

    await generatePaper({ subject: 'math', questionCount: 1 }, deps);

    const snapshot = (paperQuestionRepo.addQuestions as jest.Mock).mock.calls[0][1][0].snapshot;
    expect(snapshot.questionText).toBe('求最小值');
    expect(snapshot.options).toEqual([{ label: 'A', text: 'x=1' }]);
    expect(snapshot.image).toBe('images/a.jpg');
    expect(snapshot.answer).toBe('x=2');
    expect(snapshot.knowledgePoints).toEqual(['二次函数最值']);
    expect(snapshot.difficulty).toBe(0.6);
  });

  test('10. 创建失败回滚：写入异常 → reject 且无半成品', async () => {
    const rows = [makeWrongRow({ id: 'wq-1' })];
    const { deps } = makeDeps({ rowsBySubject: rows, createPaperError: new Error('db write failed') });

    await expect(generatePaper({ subject: 'math', questionCount: 1 }, deps)).rejects.toThrow(PaperGenerationError);
    await expect(generatePaper({ subject: 'math', questionCount: 1 }, deps)).rejects.toThrow(/已回滚/);
  });

  test('非法科目 → 明确错误', async () => {
    const { deps } = makeDeps();
    await expect(generatePaper({ subject: 'physics' as never, questionCount: 1 }, deps)).rejects.toThrow(/非法科目/);
  });

  test('questionCount 非正整数 → 明确错误', async () => {
    const { deps } = makeDeps();
    await expect(generatePaper({ subject: 'math', questionCount: 0 }, deps)).rejects.toThrow(/questionCount/);
  });

  test('非 AI 模式不调用 AI 生成', async () => {
    const rows = [makeWrongRow({ id: 'wq-noai', vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }), knowledge_points: '["二次函数"]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockClear();

    await generatePaper({ subject: 'math', questionCount: 1 }, deps);

    expect(generateQuestionWithProvider).not.toHaveBeenCalled();
  });

  test('question_count 更新为实际题目数', async () => {
    const rows = [
      makeWrongRow({ id: 'wq-c1', vision_result: JSON.stringify({ questionText: '题1', options: [], questionType: 'choice', correctAnswer: 'A' }), knowledge_points: '["x"]' }),
      makeWrongRow({ id: 'wq-c2', vision_result: JSON.stringify({ questionText: '题2', options: [], questionType: 'choice', correctAnswer: 'B' }), knowledge_points: '["x"]' }),
    ];
    const { deps, paperRepo } = makeDeps({ rowsBySubject: rows });

    await generatePaper({ subject: 'math', questionCount: 2 }, deps);

    expect(paperRepo.updateQuestionCount).toHaveBeenCalledWith(expect.any(String), 2);
  });

  test('aiGenerate 时 sourceQuestion 传给 AI', async () => {
    const rows = [makeWrongRow({ id: 'wq-ai', vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }), knowledge_points: '["二次函数"]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockResolvedValue({ success: true, content: JSON.stringify({ subjectId: 'math', questionText: '变式题', options: [], answer: 'x=1', difficulty: 0.6 }) });

    await generatePaper({ subject: 'math', questionCount: 1, aiGenerate: true }, deps);

    const providerArg = (generateQuestionWithProvider as jest.Mock).mock.calls[0][0];
    const input = (generateQuestionWithProvider as jest.Mock).mock.calls[0][1];
    expect(providerArg.models).toEqual(['exam-model']);
    expect(input.sourceQuestion).toContain('求最小值');
    expect(input.questionType).toBe('calculation');
    expect(input.knowledgePoint).toBe('二次函数');
  });

  test('aiGenerate 解析 markdown JSON', async () => {
    const rows = [makeWrongRow({ id: 'wq-md', vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }), knowledge_points: '["二次函数"]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockResolvedValue({ success: true, content: '```json\n{"questionText":"变式题","options":[],"answer":"x=1"}\n```' });

    await expect(generatePaper({ subject: 'math', questionCount: 1, aiGenerate: true }, deps)).resolves.toBeDefined();
  });

  test('aiGenerate 解析带说明文字 JSON', async () => {
    const rows = [makeWrongRow({ id: 'wq-text', vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }), knowledge_points: '["二次函数"]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockResolvedValue({ success: true, content: '以下是生成题目：\n{"questionText":"变式题","options":[],"answer":"x=1"}\n如有问题请指正。' });

    await expect(generatePaper({ subject: 'math', questionCount: 1, aiGenerate: true }, deps)).resolves.toBeDefined();
  });

  test('aiGenerate 解析嵌套 JSON string', async () => {
    const rows = [makeWrongRow({ id: 'wq-nested', vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }), knowledge_points: '["二次函数"]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockResolvedValue({ success: true, content: '"{\\"questionText\\":\\"变式题\\",\\"options\\":[],\\"answer\\":\\"x=1\\"}"' });

    await expect(generatePaper({ subject: 'math', questionCount: 1, aiGenerate: true }, deps)).resolves.toBeDefined();
  });

  test('aiGenerate 兼容 questions 数组格式', async () => {
    const rows = [makeWrongRow({ id: 'wq-q', vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }), knowledge_points: '["二次函数"]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockResolvedValue({ success: true, content: JSON.stringify({ questions: [{ questionText: '变式题', options: [], answer: 'x=1' }] }) });

    await expect(generatePaper({ subject: 'math', questionCount: 1, aiGenerate: true }, deps)).resolves.toBeDefined();
  });

  test('aiGenerate 兼容 data 包装格式', async () => {
    const rows = [makeWrongRow({ id: 'wq-data', vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }), knowledge_points: '["二次函数"]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockResolvedValue({ success: true, content: JSON.stringify({ data: { questionText: '变式题', options: [], answer: 'x=1' } }) });

    await expect(generatePaper({ subject: 'math', questionCount: 1, aiGenerate: true }, deps)).resolves.toBeDefined();
  });

  test('aiGenerate 字段映射 question/title/choices/correctAnswer', async () => {
    const rows = [makeWrongRow({ id: 'wq-map', vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }), knowledge_points: '["二次函数"]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockResolvedValue({ success: true, content: JSON.stringify({ title: '变式题', choices: [{ label: 'A', text: '1' }], correctAnswer: 'x=1' }) });

    await expect(generatePaper({ subject: 'math', questionCount: 1, aiGenerate: true }, deps)).resolves.toBeDefined();
  });

  test('aiGenerate 字段缺失时明确报错', async () => {
    const rows = [makeWrongRow({ id: 'wq-miss', vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }), knowledge_points: '["二次函数"]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockResolvedValue({ success: true, content: JSON.stringify({ foo: 'bar' }) });

    await expect(generatePaper({ subject: 'math', questionCount: 1, aiGenerate: true }, deps)).rejects.toThrow('AI返回成功，但题目字段缺失');
  });

  test('aiGenerate 非法 JSON 明确报错', async () => {
    const rows = [makeWrongRow({ id: 'wq-bad', vision_result: JSON.stringify({ questionText: '求最小值', options: [], questionType: 'calculation', correctAnswer: 'x=2' }), knowledge_points: '["二次函数"]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockResolvedValue({ success: true, content: '这不是 JSON' });

    await expect(generatePaper({ subject: 'math', questionCount: 1, aiGenerate: true }, deps)).rejects.toThrow('AI返回格式无法解析');
  });

  test('空 sourceQuestion 不调用 AI', async () => {
    const rows = [makeWrongRow({ id: 'wq-empty', title: '', extracted_text: '', vision_result: JSON.stringify({ questionText: '', options: [], questionType: '', correctAnswer: '' }), knowledge_points: '[]' })];
    const { deps } = makeDeps({ rowsBySubject: rows });
    (generateQuestionWithProvider as jest.Mock).mockClear();

    await expect(generatePaper({ subject: 'math', questionCount: 1, aiGenerate: true }, deps)).rejects.toThrow(PaperGenerationError);
    expect(generateQuestionWithProvider).not.toHaveBeenCalled();
  });

  test('试卷标题含科目名 + config 含组卷参数', async () => {
    const rows = [makeWrongRow({ id: 'wq-1', difficulty: 0.3 })];
    const { deps, paperRepo } = makeDeps({ rowsBySubject: rows });

    await generatePaper({ subject: 'math', questionCount: 1, difficulty: 'easy', sortMode: 'difficulty' }, deps);

    const createCall = (paperRepo.createPaper as jest.Mock).mock.calls[0];
    expect(createCall[0].title).toBe('数学错题卷');
    expect(createCall[0].subjectId).toBe('math');
    expect(createCall[0].status).toBe('completed');
    expect(createCall[0].config).toMatchObject({ subject: 'math', questionCount: 1, difficulty: 'easy', sortMode: 'difficulty' });
  });
});
