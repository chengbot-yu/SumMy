/**
 * server/src/vision/normalize.ts —— VisionOutput 后端安全兜底（Phase 5.2.1）。
 *
 * 解决真实验证发现的 P1 问题：
 *   1. Qwen 多题结构输出不稳定（questions/studentAnswers 常为空，答案列表
 *      被错放进 studentWork，如 "41.B\n42.A\n43.D..."）。
 *   2. 顶层 studentAnswer="B" 与真实答案列表冲突（"学生答案B覆盖10题"）。
 *
 * 兜底策略（答案来源优先级）：
 *   studentAnswers（已有）
 *     > studentWork 解析出的编号答案
 *       > 顶层 studentAnswer（单题）
 *
 * 当多题答案列表（studentAnswers）非空时，强制清空顶层 studentAnswer，
 * 避免单题字段 B 污染多题结果。
 */

import type { VisionOutput, VisionQuestion, VisionStudentAnswer } from './types';
import { detectSuspiciousStudentAnswer } from './studentAnswerGuard';

/** 内容不完整警告文案（答案卡缺题干/选项场景）。 */
export const INCOMPLETE_STEM_WARNING =
  '检测到学生答案编号，但未识别到对应题干和选项，请上传包含完整题目内容的图片。';

/** 题干无效警告文案（结构存在但题干为无意义占位，如纯数字空号）。 */
export const INVALID_STEM_WARNING =
  '检测到题目结构但未识别到有效题干，请上传包含完整题目的图片。';

/**
 * 判断 questions 是否为"空壳"：存在且非空，但所有项的题干与选项都为空。
 * 空壳 questions 无展示价值（前端会渲染无意义的空题目），应被清理。
 */
export function isEmptyQuestionStems(questions: VisionQuestion[] | undefined): boolean {
  if (!questions || questions.length === 0) return false;
  return questions.every((q) => {
    const noText = !q.questionText || q.questionText.trim().length === 0;
    const noOptions = !q.options || q.options.length === 0;
    return noText && noOptions;
  });
}

/**
 * 判断单个题干文本是否为"无效占位"。
 * 无效：空字符串、纯数字（如空号 "61"、"62"）、纯标点/符号（无语义）。
 * 有效：含中日英文字符的语义文本（如 "春になると桜が咲く"）、完整文章。
 */
export function isInvalidQuestionText(text: string | null | undefined): boolean {
  if (!text) return true;
  const t = text.trim();
  if (t.length === 0) return true;
  // 纯数字占位（空号）
  if (/^\d+$/.test(t)) return true;
  // 纯标点/符号，无语义
  if (/^[\s\p{P}\p{S}]+$/u.test(t)) return true;
  return false;
}

/**
 * 判断 questions 是否"所有题干都无效"（空/纯数字/无语义占位）。
 * 与 isEmptyQuestionStems 的区别：本函数只关心题干文本有效性，不要求选项也为空。
 */
export function hasInvalidQuestionStems(questions: VisionQuestion[] | undefined): boolean {
  if (!questions || questions.length === 0) return false;
  return questions.every((q) => isInvalidQuestionText(q.questionText));
}

/** 从文本中解析编号答案（如 "41.A"、"41. A"、"42．B"、"43)C"、"44：D"）。 */
export function parseNumberedAnswers(text: string | null | undefined): VisionStudentAnswer[] {
  if (!text) return [];

  // 匹配：题号(1-3位) + 分隔符(. ． 、 ) ） : ：) + 单个答案字母(A-H)
  const re = /(\d{1,3})\s*[.．、)）:：]\s*([A-Ha-h])\b/g;
  const result: VisionStudentAnswer[] = [];
  const seen = new Set<number>();

  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const questionNo = Number(match[1]);
    const answer = match[2].toUpperCase();
    if (!seen.has(questionNo)) {
      seen.add(questionNo);
      result.push({ questionNo, answer });
    }
  }

  // 按题号升序排序，保证展示稳定
  result.sort((a, b) => a.questionNo - b.questionNo);
  return result;
}

/** 圈号数字 → 题号（支持 ①-⑳）。 */
const CIRCLED_NUMBER_MAP: Record<string, number> = {
  '①': 1, '②': 2, '③': 3, '④': 4, '⑤': 5,
  '⑥': 6, '⑦': 7, '⑧': 8, '⑨': 9, '⑩': 10,
  '⑪': 11, '⑫': 12, '⑬': 13, '⑭': 14, '⑮': 15,
  '⑯': 16, '⑰': 17, '⑱': 18, '⑲': 19, '⑳': 20,
};

/** 解析圈号编号答案，如 "①A②B③C"。 */
export function parseCircledAnswers(text: string | null | undefined): VisionStudentAnswer[] {
  if (!text) return [];

  const re = /([①-⑳])\s*([A-Ha-h])\b/g;
  const result: VisionStudentAnswer[] = [];
  const seen = new Set<number>();

  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const questionNo = CIRCLED_NUMBER_MAP[match[1]];
    const answer = match[2].toUpperCase();
    if (questionNo !== undefined && !seen.has(questionNo)) {
      seen.add(questionNo);
      result.push({ questionNo, answer });
    }
  }

  result.sort((a, b) => a.questionNo - b.questionNo);
  return result;
}

/** 解析无题号的连续字母答案列表，如 "A B C D" 或 "A\nB\nC"。少于 2 项视为单题答案，不拆分。 */
export function parseBareLetterAnswers(text: string | null | undefined): VisionStudentAnswer[] {
  if (!text) return [];

  const tokens = text.trim().split(/[\s,，、;；]+/).filter(Boolean);
  if (tokens.length < 2) return [];

  const answers = tokens
    .map((token) => token.trim().toUpperCase())
    .filter((token) => /^[A-H]$/.test(token));
  if (answers.length < 2) return [];

  return answers.map((answer, index) => ({
    questionNo: index + 1,
    answer,
  }));
}

/**
 * 统一答案拆分函数：
 * 支持 "1.A 2.B 3.C"、"1.A\\n2.B\\n3.C"、"①A②B③C"、"A B C D"。
 * 输出统一结构 VisionStudentAnswer[]；单题答案或无法识别时返回空数组。
 */
export function parseStudentAnswerString(text: string | null | undefined): VisionStudentAnswer[] {
  if (!text) return [];

  const numbered = parseNumberedAnswers(text);
  if (numbered.length > 0) return numbered;

  const circled = parseCircledAnswers(text);
  if (circled.length > 0) return circled;

  return parseBareLetterAnswers(text);
}

/**
 * Phase 9：从学生手写过程（studentWork）中尽力提取最终答案。
 * 规则（按优先级）：
 *   1. "答：" 后内容
 *   2. 结论性表达（所以/故/因此/综上）后内容
 *   3. 最后一个 "=" 后的结果
 * 仅用于 studentAnswer 为空且 studentWork 存在时的补充提取；不删除 studentWork。
 */
export function extractFinalAnswerFromWork(work: string | null | undefined): string {
  if (!work) return '';
  const text = work.trim();
  if (text.length === 0) return '';

  // 1) 答：/ 答案：
  const answerMarker = text.match(/答[案]?[：:]\s*([^\n]+)/);
  if (answerMarker && answerMarker[1].trim().length > 0) {
    return answerMarker[1].trim();
  }

  // 2) 结论性表达（取最后一条，更接近最终结论）
  const conclusions = [...text.matchAll(/(?:所以|故|因此|综上)[，,：:\s]*([^\n]+)/g)];
  if (conclusions.length > 0) {
    const last = conclusions[conclusions.length - 1];
    if (last && last[1] && last[1].trim().length > 0) {
      return last[1].trim();
    }
  }

  // 3) 最后一个 "=" 之后的结果（从最后一行往前找）
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const eq = lines[i].match(/=\s*(.+)$/);
    if (eq && eq[1].trim().length > 0) {
      return eq[1].trim();
    }
  }

  return '';
}

/**
 * 规范化 VisionOutput：应用答案来源优先级 + 禁止单题答案覆盖多题。
 * 纯函数，不修改入参。
 */
export function normalizeVisionOutput(vo: VisionOutput): VisionOutput {
  // 优先级 1：已有 studentAnswers
  let studentAnswers = vo.studentAnswers;

  // 优先级 2：studentWork 解析
  if ((!studentAnswers || studentAnswers.length === 0) && vo.studentWork) {
    const parsed = parseStudentAnswerString(vo.studentWork);
    if (parsed.length > 0) {
      studentAnswers = parsed;
    }
  }

  // 优先级 2b：studentAnswer 本身是编号答案字符串（如 "1.A 2.B 3.C"、"①A②B③C"、"A B C D"）
  if ((!studentAnswers || studentAnswers.length === 0) && vo.studentAnswer) {
    const parsed = parseStudentAnswerString(vo.studentAnswer);
    if (parsed.length > 0) {
      studentAnswers = parsed;
    }
  }

  // 多题答案列表非空时，清空顶层 studentAnswer（禁止"B 覆盖 10 题"）
  // Phase 9 修复：区分来源——
  //   * 模型直接输出的单条 studentAnswers：顶层已有明确答案则保留（不覆盖），顶层为空则回填唯一答案
  //   * studentWork 解析生成的编号列表（parsedFromWork）：保持原多题保护（清空顶层）
  const parsedFromWork = !vo.studentAnswers || vo.studentAnswers.length === 0;
  const hasMultiAnswers = !!studentAnswers && studentAnswers.length > 0;
  let studentAnswer: string | null;
  if (hasMultiAnswers) {
    studentAnswer =
      studentAnswers!.length === 1 && !parsedFromWork && vo.studentAnswer
        ? vo.studentAnswer
        : null;
  } else {
    studentAnswer = vo.studentAnswer;
  }

  // 模型直接输出的单条 studentAnswers 且顶层为空 → 同步唯一答案到顶层（保留数组、不删除结构）
  if (studentAnswers && studentAnswers.length === 1 && !parsedFromWork && !studentAnswer) {
    const single = studentAnswers[0];
    if (single && typeof single.answer === 'string' && single.answer.trim().length > 0) {
      studentAnswer = single.answer.trim();
    }
  }

  // Phase 7.8：学生答案污染检测 —— 单字母/双字母疑似选项标签且无手写证据 → 置空 + 人工确认
  // 仅在 answerSource 显式为 unknown 时触发（避免误杀合法单题答案 A/B/C/D）
  const handwritingEvidence =
    vo.answerSource === 'handwriting' || (vo.studentWork && vo.studentWork.trim().length > 0);
  const answerSourceUnknown = vo.answerSource === 'unknown';
  const suspicious = answerSourceUnknown
    ? detectSuspiciousStudentAnswer(studentAnswer, !!handwritingEvidence)
    : { suspicious: false };
  if (suspicious.suspicious) {
    studentAnswer = null;
  }

  // Phase 9：studentAnswer 为空但 studentWork 存在 → 尽力提取最终答案（补充字段，不删除 studentWork）
  if (!studentAnswer && vo.studentWork && vo.studentWork.trim().length > 0) {
    const extracted = extractFinalAnswerFromWork(vo.studentWork);
    if (extracted) {
      studentAnswer = extracted;
    }
  }

  // Phase 5.3.1 + 5.3.3：识别完整性保护
  //   5.3.1 空壳：题干+选项全空（答案卡）→ 清理 + INCOMPLETE_STEM_WARNING
  //   5.3.3 无效题干：结构存在但题干是无意义占位（如纯数字 "61"）→ 清理 + INVALID_STEM_WARNING
  const isStemless = isEmptyQuestionStems(vo.questions);
  const hasInvalidStems = !isStemless && hasInvalidQuestionStems(vo.questions);

  const questions = isStemless || hasInvalidStems ? undefined : vo.questions;
  const recognitionWarnings = (() => {
    const base = vo.recognitionWarnings ?? [];
    if (suspicious.suspicious) {
      return [...base, suspicious.reason ?? '学生答案疑似污染，已清空'];
    }
    if (isStemless) {
      return [...base, INCOMPLETE_STEM_WARNING];
    }
    if (hasInvalidStems) {
      return [...base, INVALID_STEM_WARNING];
    }
    return vo.recognitionWarnings;
  })();

  return {
    ...vo,
    studentAnswer,
    ...(suspicious.suspicious ? { answerSource: 'unknown' as const, needsHumanReview: true } : {}),
    // 显式覆盖：空壳/无效 questions 置为 undefined（JSON 序列化时该键会被省略）
    questions,
    ...(studentAnswers && studentAnswers.length > 0 ? { studentAnswers } : {}),
    ...(recognitionWarnings !== undefined ? { recognitionWarnings } : {}),
  };
}
