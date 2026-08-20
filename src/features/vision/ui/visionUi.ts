/**
 * features/vision/ui/visionUi.ts —— Vision Review UI 展示映射（Phase 7.6）。
 *
 * 题型/答案来源中文标签。学科名称走 core/subjectNames.ts 统一映射。
 */

/** 题型 → 中文标签。 */
export const QUESTION_TYPE_LABELS: Record<string, string> = {
  choice: '选择题',
  fill_blank: '填空题',
  calculation: '计算题',
  proof: '证明题',
  graph_analysis: '图像/函数分析',
  material_analysis: '材料分析',
  map_analysis: '地图分析',
  reading: '阅读理解',
  other: '其他',
};

/** 答案来源 → 中文标签。 */
export const ANSWER_SOURCE_LABELS: Record<string, string> = {
  handwriting: '手写答案',
  printed_choice: '选择题勾选',
  unknown: '无法确认',
};

/** 质量等级 → 中文标签。 */
export const QUALITY_LEVEL_LABELS: Record<string, string> = {
  good: '识别质量良好',
  warning: '识别质量一般',
  poor: '识别质量较差',
};

/** 可选的题型列表（供选择器使用）。 */
export const QUESTION_TYPE_OPTIONS = [
  'choice',
  'fill_blank',
  'calculation',
  'proof',
  'graph_analysis',
  'material_analysis',
  'map_analysis',
  'reading',
  'other',
];

/** 数学主观题标记（用于提示，不自动修改）。 */
const MATH_SUBJECTIVE_MARKERS = ['证明', '求证', '计算过程', '解：', '解答'];

/**
 * 数学主观题检测提示（纯函数）：
 * 当 subject=math 且 questionType=choice，但题干较长或含主观题标记时，
 * 返回提示文案；否则返回 null。只提示，不自动修改。
 */
export function detectMathSubjectiveHint(
  subject: string,
  questionType: string,
  questionText: string,
): string | null {
  if (subject !== 'math' || questionType !== 'choice') return null;
  const text = questionText ?? '';
  const hasMarker = MATH_SUBJECTIVE_MARKERS.some((m) => text.includes(m));
  const isLong = text.trim().length >= 80;
  if (hasMarker || isLong) {
    return '检测到可能为数学主观题，请确认题型';
  }
  return null;
}
