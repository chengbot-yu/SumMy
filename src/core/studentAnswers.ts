/**
 * src/core/studentAnswers.ts —— 学生答案展示格式化。
 *
 * 多题模式：显示编号答案汇总（41.B / 42.A ...）。
 * 单题模式：显示单个答案（B）。
 *
 * 纯函数，便于单元测试。
 */

export interface StudentAnswerItem {
  questionNo: number;
  answer: string;
}

export interface StudentAnswersFormatResult {
  /** 多题模式：true 时用 summaryLines 显示列表。 */
  isMulti: boolean;
  /** 多题模式：格式化后的行（如 "41.B"）。 */
  summaryLines: string[];
  /** 单题模式：单个答案字符串。 */
  singleAnswer: string | null;
}

/**
 * 格式化学生答案展示。
 * @param studentAnswers 多题编号答案列表（可空）
 * @param studentAnswer 单题答案（可空）
 */
export function formatStudentAnswers(
  studentAnswers: StudentAnswerItem[] | null | undefined,
  studentAnswer: string | null | undefined,
): StudentAnswersFormatResult {
  if (studentAnswers && studentAnswers.length > 0) {
    return {
      isMulti: true,
      summaryLines: studentAnswers.map((sa) => `${sa.questionNo}.${sa.answer}`),
      singleAnswer: null,
    };
  }
  return {
    isMulti: false,
    summaryLines: [],
    singleAnswer: studentAnswer && studentAnswer.trim().length > 0 ? studentAnswer : null,
  };
}
