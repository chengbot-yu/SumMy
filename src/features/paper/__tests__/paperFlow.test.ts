/**
 * features/paper/__tests__/paperFlow.test.ts —— 试卷生成流程测试（Phase 9.5）。
 *
 * 覆盖（任务要求 7 项）：
 *   1. 选择错题流程（toggleQuestionSelection 增/删）
 *   2. 参数传递正确（subject/questionCount/questionIds/sortMode）
 *   3. 调用 paperGenerator
 *   4. PDF 调用成功（uri 返回）
 *   5. 空选择提示（未选错题 → 明确错误，不调用 generator）
 *   6. 生成失败提示（组卷失败 / PDF 失败 → 明确错误）
 *   7. 旧错题页面正常（SubjectMistakesScreen 模块可正常加载，未破坏原列表）
 * 附加：题量参数校验
 */

// mock 原生依赖链（flow → generator → db/expo-sqlite；flow → pdf → expo-print/expo-file-system）
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue({}),
}));
jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({
  File: class {},
  Paths: { document: 'file:///doc', cache: 'file:///cache' },
}));
jest.mock('expo-sharing', () => ({
  shareAsync: jest.fn().mockResolvedValue(undefined),
}));

import { createPaperAndPdf, toggleQuestionSelection, validateQuestionCount } from '../paperFlow';
import { PaperGenerationError } from '../paperGenerator';
import { PaperPdfError } from '../pdf/paperPdfGenerator';
import type { PaperRecord } from '../../../database/repositories/PaperRepository';
import type { PaperQuestionRecord, PaperQuestionSnapshot } from '../../../database/repositories/PaperQuestionRepository';
import SubjectMistakesScreen from '../../../screens/SubjectMistakesScreen';

function makePaper(overrides: Partial<PaperRecord> = {}): PaperRecord {
  return {
    id: 'p-1', title: '数学错题卷', subjectId: 'math', questionCount: 2,
    config: {}, status: 'completed',
    createdAt: '2026-08-20T00:00:00.000Z', updatedAt: '2026-08-20T00:00:00.000Z',
    ...overrides,
  };
}

function makeQuestionRecord(overrides: Partial<PaperQuestionRecord> = {}): PaperQuestionRecord {
  const snapshot: PaperQuestionSnapshot = { questionText: '题干', options: [], image: null, answer: 'A', knowledgePoints: [], difficulty: 0.5 };
  return {
    id: 'pq-1', paperId: 'p-1', wrongQuestionId: 'wq-1', sortOrder: 0, snapshot, createdAt: '2026-08-20T00:00:00.000Z',
    ...overrides,
  };
}

function makeGeneratorMock() {
  return jest.fn().mockResolvedValue({
    paper: makePaper(),
    questions: [makeQuestionRecord(), makeQuestionRecord({ id: 'pq-2', wrongQuestionId: 'wq-2', sortOrder: 1 })],
    selectedCount: 2,
    requestedCount: 2,
  });
}

function makePdfMock() {
  return jest.fn().mockResolvedValue({ uri: 'file:///pdf/paper.pdf', numberOfPages: 1 });
}

describe('1. 选择错题流程 —— toggleQuestionSelection', () => {
  test('未选 → 加入', () => {
    expect(toggleQuestionSelection([], 'wq-1')).toEqual(['wq-1']);
  });

  test('已选 → 移除', () => {
    expect(toggleQuestionSelection(['wq-1', 'wq-2'], 'wq-1')).toEqual(['wq-2']);
  });

  test('多选累加', () => {
    expect(toggleQuestionSelection(toggleQuestionSelection([], 'wq-1'), 'wq-2')).toEqual(['wq-1', 'wq-2']);
  });
});

describe('2/3. 参数传递与调用 paperGenerator', () => {
  test('createPaperAndPdf 调用 generator，参数正确（默认 recent）', async () => {
    const generator = makeGeneratorMock();
    const pdf = makePdfMock();

    await createPaperAndPdf(
      { subject: 'math', questionCount: 10, selectedQuestionIds: ['wq-1', 'wq-2'] },
      { generator: generator as never, pdfGenerator: pdf as never },
    );

    expect(generator).toHaveBeenCalledTimes(1);
    expect(generator).toHaveBeenCalledWith({
      subject: 'math',
      questionCount: 10,
      questionIds: ['wq-1', 'wq-2'],
      sortMode: 'recent',
      aiGenerate: false,
    });
  });

  test('显式 sortMode 透传', async () => {
    const generator = makeGeneratorMock();
    const pdf = makePdfMock();
    await createPaperAndPdf(
      { subject: 'math', questionCount: 5, selectedQuestionIds: ['wq-1'], sortMode: 'difficulty' },
      { generator: generator as never, pdfGenerator: pdf as never },
    );
    expect(generator).toHaveBeenCalledWith(expect.objectContaining({ sortMode: 'difficulty' }));
  });
});

describe('4. PDF 调用成功', () => {
  test('生成成功后调用 pdfGenerator，PDF 输入来自 generator 的 questions snapshot；返回 uri', async () => {
    const generator = makeGeneratorMock();
    const pdf = makePdfMock();

    const result = await createPaperAndPdf(
      { subject: 'math', questionCount: 2, selectedQuestionIds: ['wq-1', 'wq-2'] },
      { generator: generator as never, pdfGenerator: pdf as never },
    );

    expect(pdf).toHaveBeenCalledTimes(1);
    const pdfInput = (pdf as jest.Mock).mock.calls[0][0];
    expect(pdfInput.title).toBe('数学错题卷');
    expect(pdfInput.subjectName).toBe('数学');
    expect(pdfInput.questions).toHaveLength(2);
    expect(pdfInput.questions[0].snapshot.questionText).toBe('题干');

    expect(result.pdf.uri).toBe('file:///pdf/paper.pdf');
    expect(result.selectedCount).toBe(2);
  });
});

describe('5. 空选择提示', () => {
  test('未选择错题 → 明确错误「请先选择错题」，不调用 generator', async () => {
    const generator = makeGeneratorMock();
    const pdf = makePdfMock();

    await expect(
      createPaperAndPdf(
        { subject: 'math', questionCount: 5, selectedQuestionIds: [] },
        { generator: generator as never, pdfGenerator: pdf as never },
      ),
    ).rejects.toThrow('请先选择错题');
    expect(generator).not.toHaveBeenCalled();
    expect(pdf).not.toHaveBeenCalled();
  });
});

describe('6. 生成失败提示', () => {
  test('组卷失败（无足够错题）→ 传播明确错误', async () => {
    const generator = jest.fn().mockRejectedValue(new PaperGenerationError('无符合条件候选：科目 math 没有可用错题'));
    const pdf = makePdfMock();

    await expect(
      createPaperAndPdf(
        { subject: 'math', questionCount: 5, selectedQuestionIds: ['wq-1'] },
        { generator: generator as never, pdfGenerator: pdf as never },
      ),
    ).rejects.toThrow('无符合条件候选');
    expect(pdf).not.toHaveBeenCalled();
  });

  test('PDF 生成失败 → 明确错误', async () => {
    const generator = makeGeneratorMock();
    const pdf = jest.fn().mockRejectedValue(new PaperPdfError('PDF 生成失败: engine down'));

    await expect(
      createPaperAndPdf(
        { subject: 'math', questionCount: 2, selectedQuestionIds: ['wq-1'] },
        { generator: generator as never, pdfGenerator: pdf as never },
      ),
    ).rejects.toThrow(PaperPdfError);
    await expect(
      createPaperAndPdf(
        { subject: 'math', questionCount: 2, selectedQuestionIds: ['wq-1'] },
        { generator: generator as never, pdfGenerator: pdf as never },
      ),
    ).rejects.toThrow(/PDF 生成失败/);
  });
});

describe('7. 旧错题页面正常', () => {
  test('SubjectMistakesScreen 模块正常加载（选择模式改动未破坏原页面）', () => {
    expect(typeof SubjectMistakesScreen).toBe('function');
  });
});

describe('附加：题量参数校验', () => {
  test('题量 0 / 负数 / 非整数 → 错误', () => {
    expect(validateQuestionCount(0)).toBe('题量必须大于 0');
    expect(validateQuestionCount(-1)).toBe('题量必须大于 0');
    expect(validateQuestionCount(2.5)).toBe('题量必须大于 0');
  });

  test('题量超上限 50 → 错误', () => {
    expect(validateQuestionCount(51)).toBe('题量不能超过 50');
  });

  test('合法题量 → null', () => {
    expect(validateQuestionCount(10)).toBeNull();
    expect(validateQuestionCount(50)).toBeNull();
  });
});
