/**
 * server/src/__tests__/consensus.test.ts —— Vision Consensus 测试（Phase 7.9）。
 *
 * 覆盖用户 10 项要求：
 *   1. Qwen 正确 Gemini 错误
 *   2. Gemini 正确 Qwen 错误
 *   3. 两个一致
 *   4. 数学计算题：Qwen choice + Gemini calculation → calculation
 *   5. 学生答案 A vs x=2 → x=2
 *   6. 两个 Provider 都失败
 *   7. 低 confidence 触发第二模型
 *   8. 六科回归
 *   9. choice 真实选择题不被改错
 *   10. unknown 安全输出
 */

import { runVisionConsensus, isHighConfidence, computeProviderConfidence } from '../vision/consensus/visionConsensus';
import {
  correctMathSubjectiveMisclassification,
  correctSuspiciousStudentAnswer,
  resolveQuestionTypeDisagreement,
  applyAutoCorrection,
} from '../vision/consensus/autoCorrection';
import type { VisionProvider, VisionResult } from '../vision/VisionProvider';
import type { VisionOutput } from '../vision/types';

function makeVO(overrides: Partial<VisionOutput>): VisionOutput {
  return {
    questionText: '',
    options: [],
    studentAnswer: null,
    studentWork: null,
    correctAnswer: null,
    questionType: 'other',
    formulaText: null,
    visualElements: [],
    confidence: 0.9,
    ...overrides,
  };
}

/** 构造 mock Provider：返回指定 output（可多次不同结果）。 */
function makeProvider(name: string, outputs: VisionOutput[], shouldFail = false): VisionProvider {
  let callIndex = 0;
  return {
    name,
    recognize: async (): Promise<VisionResult> => {
      if (shouldFail) throw new Error('network down');
      const output = outputs[Math.min(callIndex, outputs.length - 1)];
      callIndex += 1;
      return { output, model: name, latencyMs: 10 };
    },
  } as unknown as VisionProvider;
}

const HIGH_CONF_VO = makeVO({
  questionType: 'calculation',
  questionTypeConfidence: 0.95,
  structureConfidence: 0.9,
  studentAnswerConfidence: 0.9,
  studentAnswer: 'x=2',
  answerSource: 'handwriting',
  isSubjective: true,
  needsHumanReview: false,
});

describe('isHighConfidence / computeProviderConfidence', () => {
  test('高置信（全 >=0.8）→ true', () => {
    expect(isHighConfidence(HIGH_CONF_VO)).toBe(true);
  });

  test('低置信（questionTypeConfidence=0.5）→ false', () => {
    expect(isHighConfidence(makeVO({ ...HIGH_CONF_VO, questionTypeConfidence: 0.5 }))).toBe(false);
  });

  test('缺失置信度 → 视为通过（不强制触发二次）', () => {
    expect(isHighConfidence(makeVO({ questionType: 'choice' }))).toBe(true);
  });

  test('computeProviderConfidence 加权计算（0.4/0.3/0.3）', () => {
    // 0.95*0.4 + 0.9*0.3 + 0.9*0.3 = 0.38 + 0.27 + 0.27 = 0.92
    expect(computeProviderConfidence(HIGH_CONF_VO)).toBeCloseTo(0.92, 5);
  });
});

describe('自动纠错规则', () => {
  test('规则1：math + choice + isSubjective → calculation', () => {
    const vo = makeVO({ subject: 'math', questionType: 'choice', isSubjective: true });
    const { corrected, reasons } = correctMathSubjectiveMisclassification(vo);
    expect(corrected.questionType).toBe('calculation');
    expect(reasons.length).toBeGreaterThan(0);
  });

  test('规则1：math + choice + 非主观 → 不修改', () => {
    const vo = makeVO({ subject: 'math', questionType: 'choice', isSubjective: false });
    const { corrected } = correctMathSubjectiveMisclassification(vo);
    expect(corrected.questionType).toBe('choice');
  });

  test('规则2：字母答案无证据 → 清空 + 人工确认', () => {
    const vo = makeVO({ studentAnswer: 'A', answerSource: 'unknown' });
    const { corrected, reasons } = correctSuspiciousStudentAnswer(vo);
    expect(corrected.studentAnswer).toBe('');
    expect(corrected.answerSource).toBe('unknown');
    expect(corrected.needsHumanReview).toBe(true);
    expect(reasons.length).toBeGreaterThan(0);
  });

  test('规则2：字母答案有 handwriting → 保留', () => {
    const vo = makeVO({ studentAnswer: 'B', answerSource: 'handwriting' });
    const { corrected } = correctSuspiciousStudentAnswer(vo);
    expect(corrected.studentAnswer).toBe('B');
  });

  test('规则3：题型不一致 → 选高置信 + 人工确认', () => {
    const a = { provider: 'qwen', result: makeVO({ questionType: 'choice', questionTypeConfidence: 0.5 }), confidence: 0.5 };
    const b = { provider: 'gemini', result: makeVO({ questionType: 'calculation', questionTypeConfidence: 0.9 }), confidence: 0.9 };
    const r = resolveQuestionTypeDisagreement(a, b);
    expect(r.selected.provider).toBe('gemini');
    expect(r.needsHumanReview).toBe(true);
  });

  test('规则3：主观题型优先于 choice', () => {
    const a = { provider: 'qwen', result: makeVO({ questionType: 'choice', questionTypeConfidence: 0.9 }), confidence: 0.9 };
    const b = { provider: 'gemini', result: makeVO({ questionType: 'calculation', questionTypeConfidence: 0.7 }), confidence: 0.7 };
    const r = resolveQuestionTypeDisagreement(a, b);
    expect(r.selected.result.questionType).toBe('calculation');
    expect(r.selected.provider).toBe('gemini');
  });
});

describe('runVisionConsensus —— 双模型流程', () => {
  test('3. 两个一致 + 高置信 → 直接通过（只调一次）', async () => {
    const primary = makeProvider('qwen', [HIGH_CONF_VO]);
    const secondary = makeProvider('gemini', [HIGH_CONF_VO]);
    const result = await runVisionConsensus(primary, secondary, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.finalResult.questionType).toBe('calculation');
    expect(result.needsHumanReview).toBe(false);
    expect(result.agreementScore).toBe(1);
  });

  test('7. 低 confidence → 触发第二模型（两次调用）', async () => {
    const lowConf = makeVO({ ...HIGH_CONF_VO, questionTypeConfidence: 0.5, structureConfidence: 0.4 });
    const primary = makeProvider('qwen', [lowConf]);
    const secondary = makeProvider('gemini', [HIGH_CONF_VO]);
    const result = await runVisionConsensus(primary, secondary, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.providers).toHaveLength(2);
    expect(result.reason.some((r) => r.includes('触发副模型'))).toBe(true);
  });

  test('4. 数学计算题：Qwen choice + Gemini calculation → calculation', async () => {
    const qwenWrong = makeVO({ subject: 'math', questionType: 'choice', questionTypeConfidence: 0.6, structureConfidence: 0.5, isSubjective: false, studentAnswer: 'A', answerSource: 'unknown' });
    const geminiRight = makeVO({ subject: 'math', questionType: 'calculation', questionTypeConfidence: 0.9, structureConfidence: 0.9, isSubjective: true, studentAnswer: 'x=2', answerSource: 'handwriting' });
    const primary = makeProvider('qwen', [qwenWrong]);
    const secondary = makeProvider('gemini', [geminiRight]);
    const result = await runVisionConsensus(primary, secondary, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.finalResult.questionType).toBe('calculation');
  });

  test('5. 学生答案 A vs x=2 → 选 x=2（handwriting）', async () => {
    const a = makeVO({ questionType: 'calculation', questionTypeConfidence: 0.6, structureConfidence: 0.5, studentAnswer: 'A', answerSource: 'unknown' });
    const b = makeVO({ questionType: 'calculation', questionTypeConfidence: 0.9, structureConfidence: 0.9, studentAnswer: 'x=2', answerSource: 'handwriting' });
    const primary = makeProvider('qwen', [a]);
    const secondary = makeProvider('gemini', [b]);
    const result = await runVisionConsensus(primary, secondary, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.finalResult.studentAnswer).toBe('x=2');
  });

  test('1. Qwen 正确 Gemini 错误 → 保留 Qwen 正确结果', async () => {
    const qwenRight = makeVO({ questionType: 'calculation', questionTypeConfidence: 0.6, structureConfidence: 0.5, isSubjective: true, studentAnswer: 'x=2', answerSource: 'handwriting' });
    const geminiWrong = makeVO({ questionType: 'choice', questionTypeConfidence: 0.7, structureConfidence: 0.8, studentAnswer: 'A', answerSource: 'unknown' });
    const primary = makeProvider('qwen', [qwenRight]);
    const secondary = makeProvider('gemini', [geminiWrong]);
    const result = await runVisionConsensus(primary, secondary, { imageBase64: 'x', mimeType: 'image/jpeg' });
    // 规则3 主观优先 → qwenRight(calculation) 胜出
    expect(result.finalResult.questionType).toBe('calculation');
  });

  test('2. Gemini 正确 Qwen 错误 → 用 Gemini 结果', async () => {
    const qwenWrong = makeVO({ questionType: 'choice', questionTypeConfidence: 0.6, structureConfidence: 0.5, studentAnswer: 'A', answerSource: 'unknown' });
    const geminiRight = makeVO({ questionType: 'calculation', questionTypeConfidence: 0.9, structureConfidence: 0.9, isSubjective: true, studentAnswer: 'x=3', answerSource: 'handwriting' });
    const primary = makeProvider('qwen', [qwenWrong]);
    const secondary = makeProvider('gemini', [geminiRight]);
    const result = await runVisionConsensus(primary, secondary, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.finalResult.questionType).toBe('calculation');
    expect(result.finalResult.studentAnswer).toBe('x=3');
  });

  test('6. 两个 Provider 都失败 → 安全输出 + 人工确认', async () => {
    const primary = makeProvider('qwen', [], true);
    const secondary = makeProvider('gemini', [], true);
    const result = await runVisionConsensus(primary, secondary, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.needsHumanReview).toBe(true);
    expect(result.finalResult.questionType).toBe('other');
    expect(result.finalResult.studentAnswer).toBe('');
  });

  test('6b. 主失败副成功 → 用副结果', async () => {
    const primary = makeProvider('qwen', [], true);
    const secondary = makeProvider('gemini', [HIGH_CONF_VO]);
    const result = await runVisionConsensus(primary, secondary, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.finalResult.questionType).toBe('calculation');
    expect(result.needsHumanReview).toBe(true);
  });

  test('9. choice 真实选择题不被改错（非 math 或非主观）', async () => {
    const realChoice = makeVO({ subject: 'chinese', questionType: 'choice', questionTypeConfidence: 0.9, structureConfidence: 0.9, studentAnswer: 'C', answerSource: 'printed_choice' });
    const primary = makeProvider('qwen', [realChoice]);
    const result = await runVisionConsensus(primary, null, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.finalResult.questionType).toBe('choice');
    expect(result.finalResult.studentAnswer).toBe('C');
  });

  test('10. unknown 安全输出（低置信无副模型 → 人工确认）', async () => {
    const lowConf = makeVO({ questionType: 'other', questionTypeConfidence: 0.3, structureConfidence: 0.2, studentAnswer: '', answerSource: 'unknown', needsHumanReview: true });
    const primary = makeProvider('qwen', [lowConf]);
    const result = await runVisionConsensus(primary, null, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.needsHumanReview).toBe(true);
  });

  test('11. answerSource=none + 高置信（无副模型）→ 不因一致性不足强制人工确认（Phase 9）', async () => {
    const noneVo = makeVO({
      questionType: 'calculation',
      questionTypeConfidence: 0.6,   // 低置信触发副模型分支
      structureConfidence: 0.5,
      studentAnswer: '',
      answerSource: 'none',
      confidence: 0.95,              // >= 0.9
      needsHumanReview: false,
    });
    const primary = makeProvider('qwen', [noneVo]);
    const result = await runVisionConsensus(primary, null, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.needsHumanReview).toBe(false);
  });

  test('12. answerSource=none 但低置信（<0.9）→ 仍标记人工确认（不滥用豁免）', async () => {
    const noneLowConf = makeVO({
      questionType: 'calculation',
      questionTypeConfidence: 0.4,
      structureConfidence: 0.3,
      studentAnswer: '',
      answerSource: 'none',
      confidence: 0.7,               // < 0.9
      needsHumanReview: false,
    });
    const primary = makeProvider('qwen', [noneLowConf]);
    const result = await runVisionConsensus(primary, null, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.needsHumanReview).toBe(true);
  });

  test('13. unknown 不受 none 豁免影响（保持人工确认）', async () => {
    const unknownHighConf = makeVO({
      questionType: 'calculation',
      questionTypeConfidence: 0.5,
      structureConfidence: 0.4,
      studentAnswer: '',
      answerSource: 'unknown',
      confidence: 0.95,              // 高置信但 answerSource=unknown
      needsHumanReview: false,
    });
    const primary = makeProvider('qwen', [unknownHighConf]);
    const result = await runVisionConsensus(primary, null, { imageBase64: 'x', mimeType: 'image/jpeg' });
    expect(result.needsHumanReview).toBe(true);
  });
});

describe('六科回归', () => {
  test('8. 六科正常识别不被 consensus 破坏', async () => {
    const cases: Array<[string, string]> = [
      ['math', 'calculation'],
      ['chinese', 'choice'],
      ['foreign', 'choice'],
      ['politics', 'material_analysis'],
      ['history', 'material_analysis'],
      ['geography', 'map_analysis'],
    ];
    for (const [subject, questionType] of cases) {
      const vo = makeVO({ subject, questionType: questionType as never, questionTypeConfidence: 0.95, structureConfidence: 0.9, studentAnswerConfidence: 0.9, answerSource: 'handwriting' });
      const primary = makeProvider('qwen', [vo]);
      const result = await runVisionConsensus(primary, null, { imageBase64: 'x', mimeType: 'image/jpeg' });
      expect(result.finalResult.questionType).toBe(questionType);
    }
  });
});
