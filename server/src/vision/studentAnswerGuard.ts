/**
 * server/src/vision/studentAnswerGuard.ts —— 学生答案污染检测（Phase 7.8）。
 *
 * 检测"模型把题目选项/标签误当成学生答案"的典型污染：
 *   单字母 A/B/C/D、双字母 AA/AB/AC/BD 等。
 * 若答案过短且无 handwriting 证据 → 标记 suspicious。
 */

/** 疑似污染的字母组合（大小写统一后匹配）。 */
const SUSPICIOUS_PATTERNS = new Set(['A', 'B', 'C', 'D', 'AA', 'AB', 'AC', 'AD', 'BA', 'BB', 'BC', 'BD', 'CA', 'CB', 'CC', 'CD', 'DA', 'DB', 'DC', 'DD']);

export interface SuspiciousAnswerResult {
  suspicious: boolean;
  reason?: string;
}

/**
 * 检测学生答案是否疑似污染（选项字母被误当学生答案）。
 * @param answer 识别出的学生答案（可为空字符串）
 * @param hasHandwritingEvidence 是否有手写证据（answerSource==='handwriting' 或 studentWork 非空）
 */
export function detectSuspiciousStudentAnswer(
  answer: string | null | undefined,
  hasHandwritingEvidence: boolean = false,
): SuspiciousAnswerResult {
  if (!answer) return { suspicious: false };

  const trimmed = answer.trim().toUpperCase();
  // 去除内部空格（如 "A A" → "AA"）后检查
  const compacted = trimmed.replace(/\s+/g, '');

  // 长度过短（1-2 字符）且是字母组合
  if (compacted.length <= 2 && SUSPICIOUS_PATTERNS.has(compacted)) {
    if (!hasHandwritingEvidence) {
      return {
        suspicious: true,
        reason: `studentAnswer="${answer}" 疑似为选项标签而非真实学生答案（无手写证据）`,
      };
    }
  }

  return { suspicious: false };
}
