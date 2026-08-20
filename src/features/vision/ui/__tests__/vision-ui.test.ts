/**
 * features/vision/ui/__tests__/vision-ui.test.ts —— Vision Review UI 逻辑测试（Phase 7.6）。
 *
 * 覆盖：
 *   - 数学主观题检测（长题干+choice → 提示；proof/calculation 不提示）
 *   - 学科/题型/来源映射（无单科特判）
 *   - applyVisionReview 确认流程
 */

import { detectMathSubjectiveHint, QUESTION_TYPE_LABELS, ANSWER_SOURCE_LABELS, QUALITY_LEVEL_LABELS } from '../visionUi';
import { applyVisionReview } from '../../visionReview';

describe('detectMathSubjectiveHint —— 数学主观题提示', () => {
  test('math + choice + 长题干（>=80字）→ 提示', () => {
    const longText = '设函数 f(x)=ax²+bx+c 在区间 [0,2] 上满足 f(0)=1, f(1)=2, f(2)=3，求 a,b,c 的值并讨论其单调性，同时证明该函数在给定区间上的最值存在性。';
    const hint = detectMathSubjectiveHint('math', 'choice', longText);
    expect(hint).toBe('检测到可能为数学主观题，请确认题型');
  });

  test('math + choice + 含"证明"标记 → 提示', () => {
    expect(detectMathSubjectiveHint('math', 'choice', '证明：当 x>0 时，x+1/x >= 2')).toBe('检测到可能为数学主观题，请确认题型');
  });

  test('math + choice + 含"解："标记 → 提示', () => {
    expect(detectMathSubjectiveHint('math', 'choice', '解：由题意可知...')).toBe('检测到可能为数学主观题，请确认题型');
  });

  test('math + calculation → 不提示（已是主观题）', () => {
    expect(detectMathSubjectiveHint('math', 'calculation', '计算定积分')).toBeNull();
  });

  test('math + proof → 不提示', () => {
    expect(detectMathSubjectiveHint('math', 'proof', '证明题')).toBeNull();
  });

  test('非 math 学科 → 不提示（无单科特判）', () => {
    expect(detectMathSubjectiveHint('history', 'choice', '材料分析题')).toBeNull();
    expect(detectMathSubjectiveHint('chinese', 'choice', '阅读理解')).toBeNull();
  });

  test('math + choice + 短题干无标记 → 不提示', () => {
    expect(detectMathSubjectiveHint('math', 'choice', '选择正确答案')).toBeNull();
  });
});

describe('UI 映射（统一，无单科特判）', () => {
  test('题型中文标签', () => {
    expect(QUESTION_TYPE_LABELS.choice).toBe('选择题');
    expect(QUESTION_TYPE_LABELS.calculation).toBe('计算题');
    expect(QUESTION_TYPE_LABELS.proof).toBe('证明题');
    expect(QUESTION_TYPE_LABELS.map_analysis).toBe('地图分析');
  });

  test('答案来源中文标签', () => {
    expect(ANSWER_SOURCE_LABELS.handwriting).toBe('手写答案');
    expect(ANSWER_SOURCE_LABELS.printed_choice).toBe('选择题勾选');
    expect(ANSWER_SOURCE_LABELS.unknown).toBe('无法确认');
  });

  test('质量等级中文标签', () => {
    expect(QUALITY_LEVEL_LABELS.good).toBe('识别质量良好');
    expect(QUALITY_LEVEL_LABELS.warning).toBe('识别质量一般');
    expect(QUALITY_LEVEL_LABELS.poor).toBe('识别质量较差');
  });
});

describe('applyVisionReview 确认流程', () => {
  test('confirmed=true 清除 needsHumanReview', () => {
    const r = applyVisionReview(
      { studentAnswer: 'B', questionType: 'choice', subject: 'math', needsHumanReview: true },
      { confirmed: true, editedStudentAnswer: 'C' },
    );
    expect(r.needsHumanReview).toBe(false);
    expect(r.studentAnswer).toBe('C');
  });

  test('编辑题型/学科生效', () => {
    const r = applyVisionReview(
      { studentAnswer: 'B', questionType: 'choice', subject: 'math', needsHumanReview: true },
      { confirmed: true, editedQuestionType: 'calculation', editedSubject: 'history' },
    );
    expect(r.questionType).toBe('calculation');
    expect(r.subject).toBe('history');
  });
});
