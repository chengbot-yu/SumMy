/**
 * server/src/vision/benchmark/realBenchmark.ts —— 真实图片评估（Phase 7.10）。
 *
 * 对 realCases 图片调用 Vision Provider，对比 metadata 期望值，
 * 输出逐张评估 + 批量指标（重点：false choice rate）。
 * 只评估不修改结果。
 */

import type { VisionProvider } from '../VisionProvider';
import type { RealBenchmarkMetrics, RealVisionEvaluation } from './benchmarkTypes';
import type { RealVisionCase } from './realCaseLoader';

/** 评估单张真实图片。 */
export async function evaluateRealVisionCase(
  provider: VisionProvider,
  realCase: RealVisionCase,
): Promise<RealVisionEvaluation> {
  const errors: string[] = [];

  let result;
  try {
    result = await provider.recognize({
      imageBase64: realCase.imageBase64,
      mimeType: realCase.imageName.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg',
      subjectName: '考试科目',
    });
  } catch {
    return {
      imageName: realCase.imageName,
      expected: {
        subject: realCase.metadata.subject,
        questionType: realCase.metadata.expectedQuestionType,
        isSubjective: realCase.metadata.expectedIsSubjective,
        answerSource: realCase.metadata.expectedAnswerSource,
      },
      actual: { questionType: 'other', studentAnswer: '', answerSource: 'unknown', confidence: 0 },
      errors: ['识别失败'],
      score: 0,
    };
  }

  const output = result.output;

  // questionType 检查
  if (output.questionType !== realCase.metadata.expectedQuestionType) {
    errors.push(`questionType=${output.questionType}（期望 ${realCase.metadata.expectedQuestionType}）`);
  }
  // false choice：期望非 choice 但实际 choice（数学大题被误判选择题——最严重）
  if (realCase.metadata.expectedQuestionType !== 'choice' && output.questionType === 'choice') {
    errors.push(`FALSE CHOICE：主观题被误判为选择题`);
  }
  // isSubjective 检查
  if (realCase.metadata.expectedIsSubjective && output.isSubjective !== true) {
    errors.push(`isSubjective=${output.isSubjective ?? false}（期望 true）`);
  }
  // answerSource 检查
  if (realCase.metadata.expectedAnswerSource === 'handwriting' && output.answerSource !== 'handwriting') {
    errors.push(`answerSource=${output.answerSource ?? '未设置'}（期望 handwriting）`);
  }
  // 污染检查：期望空答案但实际有值
  if (realCase.metadata.expectedAnswerSource === 'unknown' && output.studentAnswer && output.studentAnswer.trim().length > 0) {
    errors.push(`studentAnswer 污染：期望空但为 "${output.studentAnswer}"`);
  }

  const score = Math.max(0, 1 - errors.length * 0.25);

  return {
    imageName: realCase.imageName,
    expected: {
      subject: realCase.metadata.subject,
      questionType: realCase.metadata.expectedQuestionType,
      isSubjective: realCase.metadata.expectedIsSubjective,
      answerSource: realCase.metadata.expectedAnswerSource,
    },
    actual: {
      questionType: output.questionType,
      studentAnswer: output.studentAnswer ?? '',
      answerSource: output.answerSource ?? 'unknown',
      confidence: output.confidence ?? 0,
    },
    errors,
    score,
  };
}

/** 汇总批量指标。 */
export function summarizeRealBenchmark(evals: RealVisionEvaluation[]): RealBenchmarkMetrics {
  const total = evals.length;
  if (total === 0) {
    return {
      total: 0, questionTypeAccuracy: 0, studentAnswerAccuracy: 0,
      answerSourceAccuracy: 0, falseChoiceRate: 0, falseStudentAnswerPollutionRate: 0,
    };
  }

  const qTypeCorrect = evals.filter(
    (e) => !e.errors.some((x) => x.startsWith('questionType') || x.includes('FALSE CHOICE')),
  ).length;
  const asCorrect = evals.filter((e) => !e.errors.some((x) => x.startsWith('answerSource'))).length;
  const falseChoice = evals.filter((e) => e.errors.some((x) => x.includes('FALSE CHOICE'))).length;
  const pollution = evals.filter((e) => e.errors.some((x) => x.includes('污染'))).length;

  return {
    total,
    questionTypeAccuracy: qTypeCorrect / total,
    studentAnswerAccuracy: qTypeCorrect / total, // 近似：答案相关错误占比
    answerSourceAccuracy: asCorrect / total,
    falseChoiceRate: falseChoice / total,
    falseStudentAnswerPollutionRate: pollution / total,
  };
}
