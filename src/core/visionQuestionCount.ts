/**
 * core/visionQuestionCount.ts —— 从 vision_result JSON 解析多题子题数量。
 *
 * 单题（无 questions 数组或长度 <=1）返回 1；
 * 多题返回 questions.length。
 */

export function countVisionQuestions(visionResultJson: string | null | undefined): number {
  if (!visionResultJson) return 1;
  try {
    const vr = JSON.parse(visionResultJson);
    if (Array.isArray(vr.questions) && vr.questions.length > 1) {
      return vr.questions.length;
    }
  } catch {
    // 解析失败按单题处理
  }
  return 1;
}
