/**
 * server/src/__tests__/normalize.test.ts —— VisionOutput 后端安全兜底测试（Phase 5.2.1）。
 *
 * 覆盖：
 *   - parseNumberedAnswers 解析多种编号格式
 *   - 答案来源优先级 studentAnswers > studentWork 解析 > studentAnswer
 *   - 多题答案非空时清空顶层 studentAnswer（禁止"B 覆盖 10 题"）
 *   - 单题 studentAnswer 保留
 */

import {
  parseNumberedAnswers,
  parseStudentAnswerString,
  normalizeVisionOutput,
  isEmptyQuestionStems,
  isInvalidQuestionText,
  hasInvalidQuestionStems,
  extractFinalAnswerFromWork,
  INCOMPLETE_STEM_WARNING,
  INVALID_STEM_WARNING,
} from '../vision/normalize';
import type { VisionOutput } from '../vision/types';

/** 构造最小合法 VisionOutput。 */
function makeVisionOutput(overrides: Partial<VisionOutput> = {}): VisionOutput {
  return {
    questionText: '',
    options: [],
    studentAnswer: null,
    studentWork: null,
    correctAnswer: null,
    questionType: 'grammar',
    formulaText: null,
    visualElements: [],
    confidence: 0.9,
    ...overrides,
  };
}

describe('parseNumberedAnswers —— 编号答案解析', () => {
  test('解析换行分隔的 "41. B\\n42. A\\n43. D"', () => {
    const result = parseNumberedAnswers('41. B\n42. A\n43. D');
    expect(result).toEqual([
      { questionNo: 41, answer: 'B' },
      { questionNo: 42, answer: 'A' },
      { questionNo: 43, answer: 'D' },
    ]);
  });

  test('解析紧凑格式 "41.B 42.A 43.C"（空格分隔）', () => {
    const result = parseNumberedAnswers('41.B 42.A 43.C');
    expect(result).toEqual([
      { questionNo: 41, answer: 'B' },
      { questionNo: 42, answer: 'A' },
      { questionNo: 43, answer: 'C' },
    ]);
  });

  test('解析混合分隔符 "41．B 42) C 43：D 44、A"', () => {
    const result = parseNumberedAnswers('41．B 42) C 43：D 44、A');
    expect(result).toEqual([
      { questionNo: 41, answer: 'B' },
      { questionNo: 42, answer: 'C' },
      { questionNo: 43, answer: 'D' },
      { questionNo: 44, answer: 'A' },
    ]);
  });

  test('小写答案转大写', () => {
    const result = parseNumberedAnswers('41.b 42.a');
    expect(result).toEqual([
      { questionNo: 41, answer: 'B' },
      { questionNo: 42, answer: 'A' },
    ]);
  });

  test('同一题号去重（保留首次）', () => {
    const result = parseNumberedAnswers('41.B 41.A 42.C');
    expect(result).toEqual([
      { questionNo: 41, answer: 'B' },
      { questionNo: 42, answer: 'C' },
    ]);
  });

  test('10 题完整解析（真实场景：studentWork 中的答案列表）', () => {
    const work = '41. B\n42. A\n43. D\n44. B\n45. A\n46. A\n47. C\n48. A\n49. B\n50. B';
    const result = parseNumberedAnswers(work);
    expect(result).toHaveLength(10);
    expect(result[0]).toEqual({ questionNo: 41, answer: 'B' });
    expect(result[9]).toEqual({ questionNo: 50, answer: 'B' });
  });

  test('空文本/无编号 → 空数组', () => {
    expect(parseNumberedAnswers(null)).toEqual([]);
    expect(parseNumberedAnswers(undefined)).toEqual([]);
    expect(parseNumberedAnswers('')).toEqual([]);
    expect(parseNumberedAnswers('这是解题过程，没有编号答案')).toEqual([]);
  });

describe('parseStudentAnswerString —— 统一答案拆分（Phase 9.6）', () => {
  test('A: 空格分隔 "1.A 2.B 3.C" → 编号答案数组', () => {
    expect(parseStudentAnswerString('1.A 2.B 3.C')).toEqual([
      { questionNo: 1, answer: 'A' },
      { questionNo: 2, answer: 'B' },
      { questionNo: 3, answer: 'C' },
    ]);
  });

  test('B: 换行分隔 "1.A\\n2.B\\n3.C" → 编号答案数组', () => {
    expect(parseStudentAnswerString('1.A\n2.B\n3.C')).toEqual([
      { questionNo: 1, answer: 'A' },
      { questionNo: 2, answer: 'B' },
      { questionNo: 3, answer: 'C' },
    ]);
  });

  test('C: 圈号 "①A②B③C" → 编号答案数组', () => {
    expect(parseStudentAnswerString('①A②B③C')).toEqual([
      { questionNo: 1, answer: 'A' },
      { questionNo: 2, answer: 'B' },
      { questionNo: 3, answer: 'C' },
    ]);
  });

  test('D: 无编号字母列表 "A B C D" → 从 1 开始编号', () => {
    expect(parseStudentAnswerString('A B C D')).toEqual([
      { questionNo: 1, answer: 'A' },
      { questionNo: 2, answer: 'B' },
      { questionNo: 3, answer: 'C' },
      { questionNo: 4, answer: 'D' },
    ]);
  });

  test('真实场景："B D B D A C A B B B" → 10 个编号答案', () => {
    const result = parseStudentAnswerString('B D B D A C A B B B');
    expect(result).toHaveLength(10);
    expect(result[0]).toEqual({ questionNo: 1, answer: 'B' });
    expect(result[9]).toEqual({ questionNo: 10, answer: 'B' });
  });

  test('单题答案 "A" 不拆分为多题列表', () => {
    expect(parseStudentAnswerString('A')).toEqual([]);
  });

  test('空文本/无有效答案 → 空数组', () => {
    expect(parseStudentAnswerString(null)).toEqual([]);
    expect(parseStudentAnswerString(undefined)).toEqual([]);
    expect(parseStudentAnswerString('')).toEqual([]);
    expect(parseStudentAnswerString('这是解题过程，没有编号答案')).toEqual([]);
  });
});

});

describe('normalizeVisionOutput —— 答案优先级与兜底', () => {
  test('优先级1：已有 studentAnswers → 保留原样', () => {
    const vo = makeVisionOutput({
      studentAnswers: [
        { questionNo: 41, answer: 'B' },
        { questionNo: 42, answer: 'A' },
      ],
      studentWork: '41.C 42.D', // 冲突内容，应被忽略
      studentAnswer: 'B',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswers).toEqual([
      { questionNo: 41, answer: 'B' },
      { questionNo: 42, answer: 'A' },
    ]);
    // 多题答案非空 → 顶层 studentAnswer 清空
    expect(result.studentAnswer).toBeNull();
  });

  test('优先级2：studentAnswers 为空但 studentWork 含编号 → 解析生成 studentAnswers', () => {
    const vo = makeVisionOutput({
      studentAnswers: undefined,
      studentWork: '41. B\n42. A\n43. D\n44. B\n45. A\n46. A\n47. C\n48. A\n49. B\n50. B',
      studentAnswer: 'B',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswers).toHaveLength(10);
    expect(result.studentAnswers?.[0]).toEqual({ questionNo: 41, answer: 'B' });
    // 禁止 B 覆盖
    expect(result.studentAnswer).toBeNull();
  });

  test('优先级2b：studentWork 解析出 1 个答案也走多题列表（清空顶层 studentAnswer）', () => {
    const vo = makeVisionOutput({
      studentAnswers: undefined,
      studentWork: '41.B',
      studentAnswer: 'B',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswers).toEqual([{ questionNo: 41, answer: 'B' }]);
    expect(result.studentAnswer).toBeNull();
  });

  test('优先级3：无 studentAnswers、studentWork 无编号 → 保留顶层 studentAnswer（单题）', () => {
    const vo = makeVisionOutput({
      studentAnswers: undefined,
      studentWork: '解题过程文字，无编号答案',
      studentAnswer: 'C',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswers).toBeUndefined();
    expect(result.studentAnswer).toBe('C');
  });

  test('单题：studentWork 为 null，studentAnswer 保留', () => {
    const vo = makeVisionOutput({
      studentAnswers: undefined,
      studentWork: null,
      studentAnswer: 'A',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswer).toBe('A');
    expect(result.studentAnswers).toBeUndefined();
  });

  test('studentAnswers 为空数组 + studentWork 含编号 → 兜底解析', () => {
    const vo = makeVisionOutput({
      studentAnswers: [],
      studentWork: '41.B 42.A',
      studentAnswer: 'B',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswers).toEqual([
      { questionNo: 41, answer: 'B' },
      { questionNo: 42, answer: 'A' },
    ]);
    expect(result.studentAnswer).toBeNull();
  });

  test('Phase 9.6：studentAnswers 为空且 studentAnswer 为编号答案字符串 → 拆分为 studentAnswers', () => {
    const vo = makeVisionOutput({
      studentAnswers: undefined,
      studentWork: null,
      studentAnswer: 'B D B D A C A B B B',
      answerSource: 'printed_choice',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswers).toHaveLength(10);
    expect(result.studentAnswers?.[0]).toEqual({ questionNo: 1, answer: 'B' });
    expect(result.studentAnswers?.[9]).toEqual({ questionNo: 10, answer: 'B' });
    // 多题列表存在时，顶层 studentAnswer 不再作为单题答案保留
    expect(result.studentAnswer).toBeNull();
  });

  test('Phase 9.6：studentAnswer 为 "1.A 2.B 3.C" → 拆分为编号答案数组', () => {
    const vo = makeVisionOutput({
      studentAnswers: undefined,
      studentWork: null,
      studentAnswer: '1.A 2.B 3.C',
      answerSource: 'printed_choice',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswers).toEqual([
      { questionNo: 1, answer: 'A' },
      { questionNo: 2, answer: 'B' },
      { questionNo: 3, answer: 'C' },
    ]);
    expect(result.studentAnswer).toBeNull();
  });


  test('不修改入参（纯函数）', () => {
    const vo = makeVisionOutput({
      studentWork: '41.B 42.A',
      studentAnswer: 'B',
    });
    const snapshot = JSON.stringify(vo);
    normalizeVisionOutput(vo);
    expect(JSON.stringify(vo)).toBe(snapshot);
  });

  test('保留其他字段（questionText/options/confidence 等）', () => {
    const vo = makeVisionOutput({
      questionText: '问题文本',
      options: [{ label: 'A', text: '选项' }],
      confidence: 0.7,
      studentWork: '41.B',
      studentAnswer: 'B',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.questionText).toBe('问题文本');
    expect(result.options).toEqual([{ label: 'A', text: '选项' }]);
    expect(result.confidence).toBe(0.7);
  });
});

describe('Phase 5.3.1 识别完整性保护', () => {
  test('A: questions=10 空题干（题干+选项全空）+ studentAnswers=10 → 清理 questions、保留 studentAnswers、追加 warning', () => {
    const emptyQuestions = Array.from({ length: 10 }, (_, i) => ({
      questionNo: 41 + i,
      questionText: '',
      options: [],
      studentAnswer: 'B',
    }));
    const vo = makeVisionOutput({
      questionText: '',
      options: [],
      studentAnswer: null,
      questions: emptyQuestions,
      studentAnswers: Array.from({ length: 10 }, (_, i) => ({
        questionNo: 41 + i,
        answer: 'B',
      })),
      recognitionWarnings: ['部分文字无法确认'],
    });
    const result = normalizeVisionOutput(vo);

    // questions 被清理
    expect(result.questions).toBeUndefined();
    // studentAnswers 保留
    expect(result.studentAnswers).toHaveLength(10);
    expect(result.studentAnswers?.[0]).toEqual({ questionNo: 41, answer: 'B' });
    // warning 追加（保留原有 + 新增）
    expect(result.recognitionWarnings).toContain('部分文字无法确认');
    expect(result.recognitionWarnings).toContain(INCOMPLETE_STEM_WARNING);
  });

  test('B: 正常 questions（含题干+选项）→ 不被清理，不加 warning', () => {
    const vo = makeVisionOutput({
      questions: [
        { questionNo: 41, questionText: '第41题题干', options: [{ label: 'A', text: 'x' }], studentAnswer: 'B' },
        { questionNo: 42, questionText: '第42题题干', options: [{ label: 'A', text: 'y' }], studentAnswer: 'A' },
      ],
      studentAnswers: [
        { questionNo: 41, answer: 'B' },
        { questionNo: 42, answer: 'A' },
      ],
    });
    const result = normalizeVisionOutput(vo);
    expect(result.questions).toHaveLength(2);
    expect(result.questions?.[0].questionText).toBe('第41题题干');
    expect(result.recognitionWarnings).toBeUndefined();
  });

  test('B2: questions 含题干但选项为空 → 不算空壳，不清理', () => {
    const vo = makeVisionOutput({
      questions: [
        { questionNo: 41, questionText: '第41题题干', options: [], studentAnswer: 'B' },
      ],
    });
    const result = normalizeVisionOutput(vo);
    expect(result.questions).toHaveLength(1);
    expect(result.recognitionWarnings).toBeUndefined();
  });

  test('C: 旧单题数据（无 questions/studentAnswers）→ 不影响', () => {
    const vo = makeVisionOutput({
      questionText: '单题题干',
      options: [{ label: 'A', text: 'x' }],
      studentAnswer: 'C',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.questions).toBeUndefined();
    expect(result.studentAnswer).toBe('C');
    expect(result.recognitionWarnings).toBeUndefined();
  });

  test('C2: 旧数据 questions 不存在（undefined）→ isEmptyQuestionStems 返回 false', () => {
    expect(isEmptyQuestionStems(undefined)).toBe(false);
    expect(isEmptyQuestionStems([])).toBe(false);
  });

  test('isEmptyQuestionStems: 混合（部分空题干+部分有题干）→ false', () => {
    const mixed = [
      { questionNo: 41, questionText: '', options: [], studentAnswer: 'B' },
      { questionNo: 42, questionText: '有题干', options: [], studentAnswer: 'A' },
    ];
    expect(isEmptyQuestionStems(mixed)).toBe(false);
  });
});

describe('Phase 5.3.3 题干内容有效性检测', () => {
  test('isInvalidQuestionText: 空/null → 无效', () => {
    expect(isInvalidQuestionText('')).toBe(true);
    expect(isInvalidQuestionText('   ')).toBe(true);
    expect(isInvalidQuestionText(null)).toBe(true);
    expect(isInvalidQuestionText(undefined)).toBe(true);
  });

  test('isInvalidQuestionText: 纯数字占位 "61"/"62" → 无效', () => {
    expect(isInvalidQuestionText('61')).toBe(true);
    expect(isInvalidQuestionText('62')).toBe(true);
    expect(isInvalidQuestionText('1')).toBe(true);
    expect(isInvalidQuestionText('12345')).toBe(true);
  });

  test('isInvalidQuestionText: 纯标点/符号 → 无效', () => {
    expect(isInvalidQuestionText('...')).toBe(true);
    expect(isInvalidQuestionText('---')).toBe(true);
    expect(isInvalidQuestionText('？？？')).toBe(true);
  });

  test('isInvalidQuestionText: 正常语义文本 → 有效', () => {
    expect(isInvalidQuestionText('春になると桜が咲く')).toBe(false);
    expect(isInvalidQuestionText('日本では春になると桜が咲きます')).toBe(false);
    expect(isInvalidQuestionText('What is the capital of France?')).toBe(false);
    expect(isInvalidQuestionText('cosA + sinB = 1')).toBe(false);
  });

  test('isInvalidQuestionText: 完整文章（cloze）→ 有效', () => {
    const article = '「石の上にも三年」ということわざは、苦しい状況でも我慢して必ず良い結果がという意味です。';
    expect(isInvalidQuestionText(article)).toBe(false);
  });

  test('Case A: questionText="61" + options=4 → 清理 questions + INVALID warning', () => {
    const vo = makeVisionOutput({
      questions: [
        { questionNo: 41, questionText: '61', options: [{ label: 'A', text: 'x' }, { label: 'B', text: 'y' }, { label: 'C', text: 'z' }, { label: 'D', text: 'w' }], studentAnswer: 'B' },
      ],
      studentAnswers: [{ questionNo: 41, answer: 'B' }],
    });
    const result = normalizeVisionOutput(vo);
    expect(result.questions).toBeUndefined();
    expect(result.studentAnswers).toEqual([{ questionNo: 41, answer: 'B' }]);
    expect(result.recognitionWarnings).toContain(INVALID_STEM_WARNING);
  });

  test('Case A2: 全部 questionText 为纯数字占位 → 清理 + INVALID warning（非 INCOMPLETE）', () => {
    const vo = makeVisionOutput({
      questions: [
        { questionNo: 41, questionText: '61', options: [{ label: 'A', text: 'x' }], studentAnswer: 'B' },
        { questionNo: 42, questionText: '62', options: [{ label: 'A', text: 'y' }], studentAnswer: 'A' },
      ],
      studentAnswers: [
        { questionNo: 41, answer: 'B' },
        { questionNo: 42, answer: 'A' },
      ],
    });
    const result = normalizeVisionOutput(vo);
    expect(result.questions).toBeUndefined();
    expect(result.studentAnswers).toHaveLength(2);
    expect(result.recognitionWarnings).toContain(INVALID_STEM_WARNING);
    expect(result.recognitionWarnings).not.toContain(INCOMPLETE_STEM_WARNING);
  });

  test('Case B: questionText="春になると桜が咲く" → 保留', () => {
    const vo = makeVisionOutput({
      questions: [
        { questionNo: 41, questionText: '春になると桜が咲く', options: [{ label: 'A', text: 'x' }], studentAnswer: 'B' },
      ],
    });
    const result = normalizeVisionOutput(vo);
    expect(result.questions).toHaveLength(1);
    expect(result.questions?.[0].questionText).toBe('春になると桜が咲く');
    expect(result.recognitionWarnings).toBeUndefined();
  });

  test('Case C: 旧单题数据 → 不影响', () => {
    const vo = makeVisionOutput({
      questionText: '单题题干',
      options: [{ label: 'A', text: 'x' }],
      studentAnswer: 'C',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.questions).toBeUndefined();
    expect(result.studentAnswer).toBe('C');
    expect(result.recognitionWarnings).toBeUndefined();
  });

  test('Case D: cloze 完整文章（questionText 为长文）→ 保留', () => {
    const article = '「石の上にも三年」ということわざは、苦しい状況でも我慢して必ず良い結果がという意味です。';
    const vo = makeVisionOutput({
      questions: [
        { questionNo: 41, questionText: article, options: [{ label: 'A', text: 'x' }], studentAnswer: 'B' },
      ],
    });
    const result = normalizeVisionOutput(vo);
    expect(result.questions).toHaveLength(1);
    expect(result.recognitionWarnings).toBeUndefined();
  });

  test('hasInvalidQuestionStems: undefined/空数组 → false', () => {
    expect(hasInvalidQuestionStems(undefined)).toBe(false);
    expect(hasInvalidQuestionStems([])).toBe(false);
  });

  test('hasInvalidQuestionStems: 混合（部分数字占位+部分有效题干）→ false（不整体清理）', () => {
    const mixed = [
      { questionNo: 41, questionText: '61', options: [], studentAnswer: 'B' },
      { questionNo: 42, questionText: '日本では春になると桜が咲く', options: [], studentAnswer: 'A' },
    ];
    expect(hasInvalidQuestionStems(mixed)).toBe(false);
  });
});

describe('extractFinalAnswerFromWork —— studentWork → studentAnswer 提取（Phase 9）', () => {
  test('提取 "答：" 后内容（最高优先级）', () => {
    const work = '解：2x=4\n答：x=2';
    expect(extractFinalAnswerFromWork(work)).toBe('x=2');
  });

  test('提取最后一条 "所以/因此" 后内容', () => {
    const work = 'f(x) = x^2-4x+3\n因为 (x-2)^2>=0\n所以 f(x)>= -1\n因此 最小值=-1';
    expect(extractFinalAnswerFromWork(work)).toBe('最小值=-1');
  });

  test('无结论词 → 提取最后一个 "=" 后的结果', () => {
    const work = 'f(x) = x^2 - 4x + 3\n= (x-2)^2 - 1\n最小值 = -1';
    expect(extractFinalAnswerFromWork(work)).toBe('-1');
  });

  test('无任何可提取内容 → 空字符串', () => {
    expect(extractFinalAnswerFromWork('解：化简即可')).toBe('');
    expect(extractFinalAnswerFromWork('')).toBe('');
    expect(extractFinalAnswerFromWork(null)).toBe('');
  });

  test('normalizeVisionOutput 集成：studentAnswer 空 + studentWork 存在 → 提取填入，studentWork 保留', () => {
    const vo = makeVisionOutput({
      studentAnswer: null,
      studentWork: '解：\nf(x) = x^2 - 4x + 3\n所以 f(x) >= -1',
      answerSource: 'handwriting',
      questionType: 'calculation',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswer).toBe('f(x) >= -1');
    // 不删除原字段
    expect(result.studentWork).toContain('f(x) = x^2 - 4x + 3');
  });

  test('normalizeVisionOutput 集成：studentAnswer 已有值 → 不覆盖', () => {
    const vo = makeVisionOutput({
      studentAnswer: 'B',
      studentWork: '解：选 B，因为...',
      answerSource: 'printed_choice',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswer).toBe('B');
  });

  test('Phase 9 修复：单条 studentAnswers + 顶层为空 → 同步唯一答案到顶层，保留数组', () => {
    const vo = makeVisionOutput({
      questionType: 'choice',
      studentAnswer: null,
      studentAnswers: [{ questionNo: 3, answer: 'B' }],
      answerSource: 'printed_choice',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswer).toBe('B');
    expect(result.studentAnswers).toEqual([{ questionNo: 3, answer: 'B' }]); // 保留原始结构
  });

  test('Phase 9 修复：studentAnswers 两条以上 → 顶层保持为空，不自动合并', () => {
    const vo = makeVisionOutput({
      questionType: 'reading',
      studentAnswer: null,
      studentAnswers: [
        { questionNo: 1, answer: 'A' },
        { questionNo: 2, answer: 'C' },
      ],
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswer).toBeNull();
    expect(result.studentAnswers).toHaveLength(2);
  });

  test('Phase 9 修复：已有明确顶层答案 → 不被单条 studentAnswers 覆盖', () => {
    const vo = makeVisionOutput({
      questionType: 'choice',
      studentAnswer: 'C',
      studentAnswers: [{ questionNo: 3, answer: 'B' }],
      answerSource: 'printed_choice',
    });
    const result = normalizeVisionOutput(vo);
    expect(result.studentAnswer).toBe('C');
  });
});
