/**
 * core/visionSection.ts —— 详情页"Vision 识别结果"区块显示条件。
 *
 * 只要存在以下任意一个数据，就应显示 Vision 区块：
 *   - visionText（单题题干）
 *   - visionQuestions（多题列表）
 *   - visionStudentAnswers（多题答案）
 *   - recognitionWarnings（识别警告）
 *
 * 修复：多题模式下 questionText 可能为空字符串，此时不能因为
 * visionText 为空就隐藏整个区块（否则多题展开/警告全部不可见）。
 */

export interface VisionSectionData {
  visionText: string | null;
  visionQuestions: unknown[] | null;
  visionStudentAnswers: unknown[] | null;
  recognitionWarnings: unknown[] | null;
}

export function shouldShowVisionSection(data: VisionSectionData): boolean {
  const hasText = !!data.visionText && data.visionText.trim().length > 0;
  const hasQuestions = Array.isArray(data.visionQuestions) && data.visionQuestions.length > 0;
  const hasStudentAnswers = Array.isArray(data.visionStudentAnswers) && data.visionStudentAnswers.length > 0;
  const hasWarnings = Array.isArray(data.recognitionWarnings) && data.recognitionWarnings.length > 0;
  return hasText || hasQuestions || hasStudentAnswers || hasWarnings;
}
