/**
 * server/src/__tests__/phase77b.test.ts —— Phase 7.7 续：五阶段识别流程 + 数学主观题源头修复测试。
 *
 * 覆盖（用户 6 项要求）：
 *   1. 数学计算大题文本（大量公式）→ questionType 不得为 choice（Prompt 规则 + mathRecognition）
 *   2. A/B/C/D 印刷选项无圈选 → studentAnswer=""（SINGLE-LETTER GUARD）
 *   3. 学生手写"解：x=2" → answerSource=handwriting
 *   4. 连续计算步骤 → isSubjective=true（mathRecognition）
 *   5. 普通选择题（真实选项+圈选）→ choice
 *   6. 六科回归
 */

import { QwenVisionProvider } from '../vision/QwenVisionProvider';
import { detectMathSubjectiveStructure } from '../vision/mathRecognition';
import { validateVisionOutput } from '../vision/types';

/** 捕获 Qwen prompt。 */
async function captureQwenPrompt(): Promise<string> {
  let captured = '';
  const origFetch = global.fetch;
  global.fetch = jest.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
    const body = JSON.parse((init?.body as string) ?? '{}');
    captured = (body.messages[0].content[0] as { text: string }).text;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({
          questionText: 'x', options: [], studentAnswer: null, studentWork: null,
          correctAnswer: null, questionType: 'choice', visualElements: [], confidence: 0.8,
        }) } }],
        usage: {},
      }),
    } as unknown as Response;
  });
  try {
    const provider = new QwenVisionProvider({ apiKey: 'test' });
    await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
  } finally {
    global.fetch = origFetch;
  }
  return captured;
}

describe('测试1：数学计算大题 → questionType != choice（Prompt 规则）', () => {
  test('Prompt 含数学主观题强制保护（禁止 choice）', async () => {
    const prompt = await captureQwenPrompt();
    expect(prompt).toContain('questionType 必须是 calculation/proof/graph_analysis');
    expect(prompt).toContain('禁止输出 choice');
    expect(prompt).toContain('FIVE-STAGE RECOGNITION PIPELINE');
  });

  test('mathRecognition：大量公式文本 → 主观题', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '设函数 f(x)=x³-3x²+2x，求 f(x) 的极值点并画出函数图像，同时讨论其单调区间。计算 f(1), f(2), f(3) 的值。',
      visualElements: ['graph'],
    });
    expect(r.isLikelySubjective).toBe(true);
  });
});

describe('测试2：A/B/C/D 印刷选项无圈选 → studentAnswer=""', () => {
  test('Prompt 含 SINGLE-LETTER ANSWER GUARD', async () => {
    const prompt = await captureQwenPrompt();
    expect(prompt).toContain('SINGLE-LETTER ANSWER GUARD');
    expect(prompt).toContain('"A"/"B"/"C"/"D"/"AA"/"AB"/"AC"/"BD"');
    expect(prompt).toContain('NEVER output a letter answer without visible student selection');
  });
});

describe('测试3：学生手写 → answerSource=handwriting', () => {
  test('Prompt 允许 handwriting 来源（学生手写计算过程）', async () => {
    const prompt = await captureQwenPrompt();
    expect(prompt).toContain('handwriting');
    expect(prompt).toContain('学生手写');
  });

  test('validateVisionOutput：answerSource=handwriting 通过校验', () => {
    const r = validateVisionOutput({
      questionText: 'x', options: [], studentAnswer: 'x=2', studentWork: '解：x=2',
      correctAnswer: null, questionType: 'calculation',
      visualElements: [], confidence: 0.9,
      answerSource: 'handwriting', studentAnswerConfidence: 0.92, needsHumanReview: false,
    });
    expect(r.valid).toBe(true);
    if (r.valid) {
      expect(r.output.answerSource).toBe('handwriting');
      expect(r.output.studentAnswer).toBe('x=2');
    }
  });
});

describe('测试4：连续计算步骤 → isSubjective=true', () => {
  test('mathRecognition：含"推导"/"化简" → 主观题', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '化简：由题意推导过程如下',
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(true);
  });

  test('validateVisionOutput：isSubjective=true 透传', () => {
    const r = validateVisionOutput({
      questionText: 'x', options: [], studentAnswer: null, studentWork: null,
      correctAnswer: null, questionType: 'calculation',
      visualElements: [], confidence: 0.8, isSubjective: true,
    });
    expect(r.valid).toBe(true);
    if (r.valid) expect(r.output.isSubjective).toBe(true);
  });
});

describe('测试5：普通选择题（真实选项+圈选）→ choice', () => {
  test('Prompt 允许 choice 但要求严格条件（多独立选项 + 明确圈选）', async () => {
    const prompt = await captureQwenPrompt();
    expect(prompt).toContain('A question is "choice" ONLY IF');
    expect(prompt).toContain('学生存在明确选择行为');
  });
});

describe('测试6：六科回归', () => {
  test('mathRecognition 对非 math 学科不误判', () => {
    const subjects = ['chinese', 'foreign', 'politics', 'history', 'geography'];
    for (const s of subjects) {
      const r = detectMathSubjectiveStructure({
        subject: s,
        questionText: '证明工业革命的影响（超过八十个字符的长文本用于验证非数学学科不会被误判为主观题）',
        visualElements: [],
      });
      expect(r.isLikelySubjective).toBe(false);
    }
  });

  test('validateVisionOutput 六科 questionType 均通过', () => {
    const cases: Array<[string, string]> = [
      ['math', 'calculation'],
      ['chinese', 'reading'],
      ['foreign', 'grammar'],
      ['politics', 'material_analysis'],
      ['history', 'material_analysis'],
      ['geography', 'map_analysis'],
    ];
    for (const [subject, questionType] of cases) {
      const r = validateVisionOutput({
        questionText: 'x', options: [], studentAnswer: null, studentWork: null,
        correctAnswer: null, questionType: questionType as never,
        visualElements: [], confidence: 0.8, subject,
      });
      expect(r.valid).toBe(true);
    }
  });
});
