/**
 * features/paper/pdf/__tests__/paperPdfGenerator.test.ts —— A4 PDF 生成器测试（Phase 9.4）。
 *
 * 覆盖（任务要求 10 项）：
 *   1. A4 配置正确（@page size: A4 + 页边距）
 *   2. 中文内容存在（中文字体栈 + 中文题干）
 *   3. 标题生成
 *   4. 题号连续（第1题/第2题…）
 *   5. 图片 base64 转换
 *   6. 图片缺失不崩溃（跳过）
 *   7. 空试卷失败
 *   8. 多页分页规则存在（page-break-inside: avoid + 每题独立 block）
 *   9. snapshot 读取正确（题干/选项/答案出现在 HTML）
 *   10. 公式降级文本（LaTeX 普通文本显示，无 KaTeX）
 * 附加：PDF 生成失败明确错误 / 单题图片失败不影响整卷
 */

import { buildPaperHtml, filePathToDataUri, generatePaperPdf, PaperPdfError, type FileReader } from '../paperPdfGenerator';
import type { PaperQuestionSnapshot } from '../../../../database/repositories/PaperQuestionRepository';

/** expo-print / expo-file-system 在 jest 环境不可用，mock 保证 import 安全（PDF 测试用注入 printer/reader）。 */
jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({
  File: class {},
  Paths: { document: 'file:///doc', cache: 'file:///cache' },
}));

function makeSnapshot(overrides: Partial<PaperQuestionSnapshot> = {}): PaperQuestionSnapshot {
  return {
    questionText: '求 f(x)=x²-4x+3 的最小值',
    options: [{ label: 'A', text: 'x=1' }, { label: 'B', text: 'x=2' }],
    image: null,
    answer: 'x=2',
    knowledgePoints: ['二次函数最值'],
    difficulty: 0.6,
    ...overrides,
  };
}

function makeInput(questions?: Array<{ sortOrder: number; snapshot: PaperQuestionSnapshot; imageDataUri?: string | null }>) {
  return {
    title: '数学错题卷',
    subjectName: '数学',
    questions: questions ?? [
      { sortOrder: 0, snapshot: makeSnapshot() },
      { sortOrder: 1, snapshot: makeSnapshot({ questionText: '第二题内容', answer: 'B' }) },
    ],
  };
}

describe('buildPaperHtml —— A4 试卷 HTML', () => {
  test('1. A4 配置正确：@page size A4 + 页边距', () => {
    const html = buildPaperHtml(makeInput());
    expect(html).toContain('@page');
    expect(html).toMatch(/size:\s*A4/);
    expect(html).toMatch(/margin:\s*15mm/);
  });

  test('2. 中文内容存在：中文字体栈 + 中文题干', () => {
    const html = buildPaperHtml(makeInput());
    expect(html).toContain('Microsoft YaHei');
    expect(html).toContain('PingFang SC');
    expect(html).toContain('Noto Sans SC');
    expect(html).toContain('求 f(x)=x²-4x+3 的最小值');
  });

  test('3. 标题生成：试卷标题 + 科目 + 姓名/班级/日期填写区', () => {
    const html = buildPaperHtml(makeInput());
    expect(html).toContain('数学错题卷');
    expect(html).toContain('科目：数学');
    expect(html).toContain('姓名：');
    expect(html).toContain('班级：');
    expect(html).toContain('日期：');
  });

  test('4. 题号连续：第1题 / 第2题', () => {
    const html = buildPaperHtml(makeInput());
    expect(html).toContain('第1题');
    expect(html).toContain('第2题');
    // 题号按 sortOrder 递增
    const first = html.indexOf('第1题');
    const second = html.indexOf('第2题');
    expect(first).toBeGreaterThan(-1);
    expect(second).toBeGreaterThan(first);
  });

  test('8. 多页分页规则存在：每题独立 block + page-break-inside avoid', () => {
    const html = buildPaperHtml(makeInput());
    expect(html).toContain('page-break-inside: avoid');
    const blocks = html.match(/class="question-block"/g) ?? [];
    expect(blocks).toHaveLength(2); // 每题为独立 block
  });

  test('9. snapshot 读取正确：题干/选项/答案出现在 HTML', () => {
    const html = buildPaperHtml(makeInput([{ sortOrder: 0, snapshot: makeSnapshot() }]));
    expect(html).toContain('A. x=1');
    expect(html).toContain('B. x=2');
    expect(html).toContain('x=2');
    // 选择题有较短解答空间（short）
    expect(html).toContain('answer-space short');
  });

  test('10. 公式降级文本：LaTeX 以普通文本显示（无 KaTeX）', () => {
    const html = buildPaperHtml(makeInput([{ sortOrder: 0, snapshot: makeSnapshot({ formulaText: 'f(x)=x^2-4x+3' }) }]));
    expect(html).toContain('f(x)=x^2-4x+3');
    expect(html).not.toContain('katex');
    expect(html).not.toContain('mathjax');
  });

  test('HTML 转义：题干含特殊字符不破坏模板', () => {
    const html = buildPaperHtml(makeInput([{ sortOrder: 0, snapshot: makeSnapshot({ questionText: 'a < b && c > d "q"' }) }]));
    expect(html).toContain('&lt;');
    expect(html).toContain('&gt;');
    expect(html).toContain('&amp;');
  });

  test('includeAnswer=true 时显示答案区', () => {
    const html = buildPaperHtml({ ...makeInput(), includeAnswer: true });
    expect(html).toContain('答案：x=2');
  });
});

describe('filePathToDataUri —— 图片 base64 转换', () => {
  test('5. file path → base64 data URI（按扩展名推断 MIME）', async () => {
    const reader: FileReader = {
      exists: () => true,
      base64: async () => 'QUJD',
    };
    expect(await filePathToDataUri('images/a.png', reader)).toBe('data:image/png;base64,QUJD');
    expect(await filePathToDataUri('images/a.jpg', reader)).toBe('data:image/jpeg;base64,QUJD');
  });

  test('6. 图片缺失不崩溃：文件不存在 → null', async () => {
    const reader: FileReader = {
      exists: () => false,
      base64: async () => 'QUJD',
    };
    expect(await filePathToDataUri('images/missing.jpg', reader)).toBeNull();
  });

  test('6b. 图片读取失败 → null（不抛错）', async () => {
    const reader: FileReader = {
      exists: () => true,
      base64: async () => { throw new Error('read fail'); },
    };
    expect(await filePathToDataUri('images/bad.jpg', reader)).toBeNull();
  });
});

describe('generatePaperPdf —— PDF 生成', () => {
  const mockPrint = {
    printToFileAsync: jest.fn().mockResolvedValue({ uri: 'file:///pdf/paper.pdf', numberOfPages: 2 }),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('7. 空试卷失败：0 题 → PaperPdfError（禁止生成）', async () => {
    await expect(generatePaperPdf({ ...makeInput([]), questions: [] }, { printer: mockPrint as never }))
      .rejects.toThrow(PaperPdfError);
    await expect(generatePaperPdf({ ...makeInput([]), questions: [] }, { printer: mockPrint as never }))
      .rejects.toThrow(/空试卷/);
    expect(mockPrint.printToFileAsync).not.toHaveBeenCalled();
  });

  test('生成 PDF：即使 snapshot 有图片，HTML 也不渲染图片', async () => {
    const reader: FileReader = {
      exists: () => true,
      base64: async () => 'QUJD',
    };
    const result = await generatePaperPdf(makeInput([{ sortOrder: 0, snapshot: makeSnapshot({ image: 'images/q.png' }) }]), {
      printer: mockPrint as never,
      reader,
    });

    expect(mockPrint.printToFileAsync).toHaveBeenCalledTimes(1);
    const html = (mockPrint.printToFileAsync as jest.Mock).mock.calls[0][0].html as string;
    expect(html).not.toContain('data:image/png;base64,QUJD');
    expect(result.uri).toBe('file:///pdf/paper.pdf');
    expect(result.numberOfPages).toBe(2);
  });

  test('6c. 单题图片缺失/失败 → 跳过图片，不影响整张试卷', async () => {
    const reader: FileReader = {
      exists: () => false, // 图片缺失
      base64: async () => 'QUJD',
    };
    const result = await generatePaperPdf(makeInput([{ sortOrder: 0, snapshot: makeSnapshot({ image: 'images/missing.png' }) }]), {
      printer: mockPrint as never,
      reader,
    });
    const html = (mockPrint.printToFileAsync as jest.Mock).mock.calls[0][0].html as string;
    expect(html).not.toContain('data:image');
    expect(html).toContain('第1题'); // 题目仍正常生成
    expect(result.uri).toBe('file:///pdf/paper.pdf');
  });

  test('PDF 生成前拦截 AI 污染文本', async () => {
    const contaminated = makeSnapshot({ questionText: '我们根据原题生成一道类似题…' });
    await expect(generatePaperPdf(makeInput([{ sortOrder: 0, snapshot: contaminated }]), { printer: mockPrint as never }))
      .rejects.toThrow(PaperPdfError);
    await expect(generatePaperPdf(makeInput([{ sortOrder: 0, snapshot: contaminated }]), { printer: mockPrint as never }))
      .rejects.toThrow(/禁止写入 PDF/);
  });

  test('PDF 生成失败 → PaperPdfError（明确错误）', async () => {
    const failingPrint = { printToFileAsync: jest.fn().mockRejectedValue(new Error('print engine down')) };
    await expect(generatePaperPdf(makeInput(), { printer: failingPrint as never }))
      .rejects.toThrow(PaperPdfError);
    await expect(generatePaperPdf(makeInput(), { printer: failingPrint as never }))
      .rejects.toThrow(/PDF 生成失败/);
  });
});
