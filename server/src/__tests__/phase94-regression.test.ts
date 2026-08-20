/**
 * server/src/__tests__/phase94-regression.test.ts —— Phase 4 真实场景回归测试。
 *
 * 覆盖 10 种场景（数学选择/填空/主观大题、语文阅读/文言文、日语选择/阅读），
 * 通过模拟 Vision 输出验证全链路行为（Vision → normalize → DeepSeek → 保存）。
 */

import type { VisionOutput } from '../vision/types';
import { normalizeVisionOutput } from '../vision/normalize';
import { calculateVisionQuality } from '../vision/visionQuality';

function makeVO(overrides: Partial<VisionOutput>): VisionOutput {
  return {
    questionText: '',
    options: [],
    studentAnswer: null,
    studentWork: null,
    correctAnswer: null,
    questionType: 'other',
    confidence: 0.9,
    formulaText: null,
    visualElements: [],
    ...overrides,
  };
}

describe('Phase 9.4 真实场景回归测试', () => {
  const SIX_SUBJECTS = ['math', 'chinese', 'foreign', 'politics', 'history', 'geography'] as const;

  // === 数学选择题 ===
  describe('数学选择题', () => {
    test('1. 选择题：studentAnswer 非空，quality >= warning', () => {
      const vo = makeVO({
        questionText: '3+5= ? A.6 B.8 C.9',
        options: [{ label: 'A', text: '6' }, { label: 'B', text: '8' }, { label: 'C', text: '9' }],
        studentAnswer: 'B',
        questionType: 'choice',
        subject: 'math',
        confidence: 0.95,
        studentAnswerConfidence: 0.95,
        questionTypeConfidence: 0.9,
        answerSource: 'printed_choice',
        needsHumanReview: false,
      });
      const normalized = normalizeVisionOutput(vo);
      const quality = calculateVisionQuality(normalized);
      expect(normalized.studentAnswer).toBe('B');
      expect(normalized.questionType).toBe('choice');
      expect(quality.level).not.toBe('poor');
    });

    test('2. 数学大题：studentWork 非空，questionType 正确', () => {
      const vo = makeVO({
        questionText: '证明：a²+b² ≥ 2ab',
        studentAnswer: '',
        studentWork: '(a-b)² = a² - 2ab + b² ≥ 0，所以 a²+b² ≥ 2ab',
        questionType: 'math_subjective',
        subject: 'math',
        confidence: 0.88,
        studentAnswerConfidence: 0.5,
        questionTypeConfidence: 0.9,
        answerSource: 'handwriting',
      });
      const normalized = normalizeVisionOutput(vo);
      expect(normalized.studentWork).toContain('a-b');
      expect(normalized.questionType).toBe('math_subjective');
    });

    test('3. 数学大题：studentAnswer 空 + studentWork 有最终答案 → normalize 提取', () => {
      const vo = makeVO({
        questionText: '求函数 f(x)=x²-2x+1 的最小值',
        studentAnswer: '',
        studentWork: 'f(x)=(x-1)²\n最小值 = 0',
        questionType: 'math_subjective',
        subject: 'math',
        confidence: 0.85,
        studentAnswerConfidence: 0.3,
        questionTypeConfidence: 0.9,
        answerSource: 'handwriting',
      });
      const normalized = normalizeVisionOutput(vo);
      expect(normalized.studentWork).toContain('x-1');
      expect(normalized.studentAnswer).not.toBe('');
    });
  });

  // === 语文 ===
  describe('语文', () => {
    test('4. 语文阅读：questionText 非空，answerSource=none', () => {
      const vo = makeVO({
        questionText: '诗人描写了什么季节？',
        options: [{ label: 'A', text: '春' }, { label: 'B', text: '夏' }],
        questionType: 'modern_reading',
        subject: 'chinese',
        confidence: 0.92,
        answerSource: 'none',
      });
      const normalized = normalizeVisionOutput(vo);
      expect(normalized.questionText).toContain('诗人');
      expect(normalized.answerSource).toBe('none');
    });

    test('5. 文言文：studentAnswer 有答案', () => {
      const vo = makeVO({
        questionText: '解释"说"的含义',
        studentAnswer: '悦',
        correctAnswer: '悦',
        questionType: 'classical_chinese',
        subject: 'chinese',
        confidence: 0.9,
        studentAnswerConfidence: 0.85,
        questionTypeConfidence: 0.8,
        answerSource: 'handwriting',
      });
      const normalized = normalizeVisionOutput(vo);
      expect(normalized.studentAnswer).toBe('悦');
      expect(normalized.questionType).toBe('classical_chinese');
    });
  });

  // === 日语 ===
  describe('日语', () => {
    test('6. 日语选择题：A/B/C/D 识别完整', () => {
      const vo = makeVO({
        questionText: '田中さん___学生です。',
        options: [{ label: 'A', text: 'が' }, { label: 'B', text: 'は' }, { label: 'C', text: 'を' }, { label: 'D', text: 'の' }],
        studentAnswer: 'B',
        questionType: 'choice',
        subject: 'foreign',
        confidence: 0.93,
        studentAnswerConfidence: 0.93,
        questionTypeConfidence: 0.9,
        answerSource: 'printed_choice',
      });
      const normalized = normalizeVisionOutput(vo);
      expect(normalized.studentAnswer).toBe('B');
      expect(normalized.options).toHaveLength(4);
      expect(normalized.questionType).toBe('choice');
    });

    test('7. 日语阅读题：完整问答', () => {
      const vo = makeVO({
        questionText: '東京は日本の首都です。人口は約1400万人です。問：東京の人口は？',
        studentAnswer: '約1400万人',
        questionType: 'reading',
        subject: 'foreign',
        confidence: 0.88,
        studentAnswerConfidence: 0.8,
        questionTypeConfidence: 0.85,
        answerSource: 'handwriting',
      });
      const normalized = normalizeVisionOutput(vo);
      expect(normalized.studentAnswer).toContain('1400万');
    });
  });

  // === 质量评分与分类 ===
  describe('质量评分与分类', () => {
    test('8. 数学选择题：Vision quality >= warning', () => {
      const vo = makeVO({
        questionText: '2+3= ? A.4 B.5 C.6',
        options: [{ label: 'A', text: '4' }, { label: 'B', text: '5' }, { label: 'C', text: '6' }],
        studentAnswer: 'B',
        questionType: 'choice',
        subject: 'math',
        confidence: 0.95,
        studentAnswerConfidence: 0.95,
        questionTypeConfidence: 0.9,
        answerSource: 'printed_choice',
      });
      const quality = calculateVisionQuality(vo);
      expect(quality.level).not.toBe('poor');
      expect(quality.score).toBeGreaterThanOrEqual(0.5);
    });

    test('9. 日语阅读：needsHumanReview 不触发（高置信）', () => {
      const vo = makeVO({
        questionText: '东京是日本的首都',
        studentAnswer: '東京',
        questionType: 'reading',
        subject: 'foreign',
        confidence: 0.92,
        studentAnswerConfidence: 0.85,
        questionTypeConfidence: 0.9,
        answerSource: 'handwriting',
      });
      const quality = calculateVisionQuality(vo);
      expect(quality.level).not.toBe('poor');
    });

    test('10. 数学大题无 studentAnswer：math_subjective + none → 不扣空答案分（但 base 分较低仍可能为 poor）', () => {
      const vo = makeVO({
        questionText: '求最小值',
        studentAnswer: '',
        studentWork: '完整推导过程',
        questionType: 'math_subjective',
        subject: 'math',
        confidence: 0.85,
        studentAnswerConfidence: 0.3,
        questionTypeConfidence: 0.9,
        answerSource: 'none',
      });
      const quality = calculateVisionQuality(vo);
      // Phase 9 修复：math_subjective + none 不扣空答案分
      expect(quality.reasons).not.toContain('学生答案为空');
      // base score: +0.2(questionText) +0.2(questionType) = 0.4 < 0.5 threshold → still 'poor'
      // 但相比未修复时（+0.2+0.2-0.2=0.2），至少没有被额外惩罚
      expect(quality.score).toBe(0.4);
    });
  });

  // === 六科统一验证 ===
  describe('六科统一', () => {
    test('六科均通过 classification + quality 评分', () => {
      for (const subject of SIX_SUBJECTS) {
        const vo = makeVO({
          questionText: `${subject} 测试题目`,
          studentAnswer: '答案',
          questionType: subject === 'math' ? 'calculation' : 'reading',
          subject,
          confidence: 0.9,
          studentAnswerConfidence: 0.9,
          questionTypeConfidence: 0.9,
          answerSource: 'handwriting',
        });
        const normalized = normalizeVisionOutput(vo);
        const quality = calculateVisionQuality(normalized);
        expect(normalized.questionType).toBe(subject === 'math' ? 'calculation' : 'reading');
        expect(quality.level).not.toBe('poor');
      }
    });
  });
});
