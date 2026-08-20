/**
 * server/src/__tests__/vision-types.test.ts —— VisionOutput 多题字段校验测试。
 */

import { validateVisionOutput } from '../vision/types';

describe('validateVisionOutput —— 多题字段', () => {
  test('单题模式（旧结构）仍然有效', () => {
    const input = {
      questionText: '問題文',
      options: [{ label: 'A', text: '選択肢' }],
      studentAnswer: 'A',
      studentWork: null,
      correctAnswer: null,
      questionType: 'grammar',
      formulaText: null,
      visualElements: [],
      confidence: 0.9,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.questions).toBeUndefined();
      expect(result.output.studentAnswers).toBeUndefined();
    }
  });

  test('多题模式：questions 数组被解析', () => {
    const input = {
      questionText: '',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'grammar',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      questions: [
        { questionNo: 41, questionText: '第41題', options: [{ label: 'A', text: 'x' }], studentAnswer: 'B' },
        { questionNo: 42, questionText: '第42題', options: [], studentAnswer: 'A' },
      ],
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.questions).toHaveLength(2);
      expect(result.output.questions?.[0].questionNo).toBe(41);
      expect(result.output.questions?.[0].studentAnswer).toBe('B');
      expect(result.output.questions?.[1].questionNo).toBe(42);
    }
  });

  test('多题模式：studentAnswers 列表被解析', () => {
    const input = {
      questionText: '',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'grammar',
      formulaText: null,
      visualElements: [],
      confidence: 0.7,
      studentAnswers: [
        { questionNo: 41, answer: 'B' },
        { questionNo: 42, answer: 'A' },
        { questionNo: 43, answer: 'B' },
      ],
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.studentAnswers).toHaveLength(3);
      expect(result.output.studentAnswers?.[0]).toEqual({ questionNo: 41, answer: 'B' });
      expect(result.output.studentAnswers?.[2]).toEqual({ questionNo: 43, answer: 'B' });
    }
  });

  test('studentAnswers 项缺少字段时报错', () => {
    const input = {
      questionText: '',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'grammar',
      formulaText: null,
      visualElements: [],
      confidence: 0.7,
      studentAnswers: [{ questionNo: 41 }], // 缺 answer
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(false);
  });

  test('questions 项缺少 questionText 时报错', () => {
    const input = {
      questionText: '',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'grammar',
      formulaText: null,
      visualElements: [],
      confidence: 0.7,
      questions: [{ questionNo: 41, options: [], studentAnswer: 'B' }], // 缺 questionText
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(false);
  });

  test('recognitionWarnings 被解析', () => {
    const input = {
      questionText: '問題文',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'grammar',
      formulaText: null,
      visualElements: [],
      confidence: 0.4,
      recognitionWarnings: ['图片模糊', '部分文字无法确认'],
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.recognitionWarnings).toEqual(['图片模糊', '部分文字无法确认']);
    }
  });

  test('低置信度（0.4）与 recognitionWarnings 共存', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'grammar',
      formulaText: null,
      visualElements: [],
      confidence: 0.4,
      recognitionWarnings: ['手写难以辨认'],
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.confidence).toBe(0.4);
      expect(result.output.recognitionWarnings).toContain('手写难以辨认');
    }
  });

  test('recognitionWarnings 非数组时报错', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'grammar',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      recognitionWarnings: '图片模糊', // 非数组
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(false);
  });

  test('Phase 6.2: subject 可选，存在时透传', () => {
    const input = {
      questionText: '問題文',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'reading',
      subject: 'japanese',
      formulaText: null,
      visualElements: [],
      confidence: 0.9,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.subject).toBe('japanese');
  });

  test('Phase 6.2: subject 缺失 → 不失败且缺省', () => {
    const input = {
      questionText: '問題文',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'reading',
      formulaText: null,
      visualElements: [],
      confidence: 0.9,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.subject).toBeUndefined();
  });

  test('Phase 6.2: 新题型值（calculation/map_analysis/material_analysis）通过校验', () => {
    for (const qt of ['calculation', 'map_analysis', 'material_analysis', 'proof', 'fill_blank']) {
      const input = {
        questionText: 'x',
        options: [],
        studentAnswer: null,
        studentWork: null,
        correctAnswer: null,
        questionType: qt,
        formulaText: null,
        visualElements: [],
        confidence: 0.8,
      };
      const result = validateVisionOutput(input);
      expect(result.valid).toBe(true);
    }
  });

  test('Phase 6.2: subject 非字符串 → 失败', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'reading',
      subject: 42,
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('subject');
  });

  test('Phase 7.3.1: math_subjective 题型通过校验', () => {
    const input = {
      questionText: '求函数 f(x)=x²-4x+3 的最小值',
      options: [],
      studentAnswer: null,
      studentWork: '解：f(x)=(x-2)²-1，故最小值为 -1',
      correctAnswer: null,
      questionType: 'math_subjective',
      formulaText: 'f(x)=(x-2)²-1',
      visualElements: [],
      confidence: 0.9,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.questionType).toBe('math_subjective');
  });

  test('Phase 7.4: 三个新字段透传（studentAnswerConfidence/answerSource/needsHumanReview）', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'choice',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      studentAnswerConfidence: 0.6,
      answerSource: 'handwriting',
      needsHumanReview: true,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.studentAnswerConfidence).toBe(0.6);
      expect(result.output.answerSource).toBe('handwriting');
      expect(result.output.needsHumanReview).toBe(true);
    }
  });

  test('Phase 7.4: 三个新字段缺失 → 不失败（可选）', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'choice',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.studentAnswerConfidence).toBeUndefined();
      expect(result.output.answerSource).toBeUndefined();
      expect(result.output.needsHumanReview).toBeUndefined();
    }
  });

  test('Phase 7.4: studentAnswerConfidence 超出 0-1 → 失败', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'choice',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      studentAnswerConfidence: 1.5,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('studentAnswerConfidence');
  });

  test('Phase 7.4: answerSource 非法值 → 失败', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'choice',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      answerSource: 'printed_answer',
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('answerSource');
  });

  test('Phase 9: answerSource="none"（确认无学生作答）→ 通过校验并透传', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'math_subjective',
      formulaText: null,
      visualElements: [],
      confidence: 0.9,
      answerSource: 'none',
      needsHumanReview: false,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.answerSource).toBe('none');
      expect(result.output.studentAnswer).toBeNull();
      expect(result.output.needsHumanReview).toBe(false);
    }
  });

  test('Phase 7.4: needsHumanReview 非布尔 → 失败', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'choice',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      needsHumanReview: 'yes',
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('needsHumanReview');
  });

  test('Phase 7.7: isSubjective 透传（布尔）', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'calculation',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      isSubjective: true,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.isSubjective).toBe(true);
  });

  test('Phase 7.7: isSubjective 缺失 → 不失败（可选）', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'choice',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.isSubjective).toBeUndefined();
  });

  test('Phase 7.7: isSubjective 非布尔 → 失败', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'choice',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      isSubjective: 'yes',
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('isSubjective');
  });

  test('Phase 7.7续: questionTypeConfidence/structureConfidence 透传', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'calculation',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      questionTypeConfidence: 0.85,
      structureConfidence: 0.9,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.questionTypeConfidence).toBe(0.85);
      expect(result.output.structureConfidence).toBe(0.9);
    }
  });

  test('Phase 7.7续: 置信度越界 → 失败', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'choice',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      questionTypeConfidence: 1.2,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('questionTypeConfidence');
  });

  test('Phase 7.7续: 置信度缺失 → 不失败（可选）', () => {
    const input = {
      questionText: 'x',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'choice',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
    };
    const result = validateVisionOutput(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.questionTypeConfidence).toBeUndefined();
      expect(result.output.structureConfidence).toBeUndefined();
    }
  });
});
