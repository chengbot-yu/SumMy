/**
 * server/src/vision/mathRecognition.ts —— 数学主观题结构检测（Phase 7.7）。
 *
 * 纯函数：判断识别结果是否"疑似数学主观题被误判为选择题"。
 * 用于 analyze 流程保护：不自动修改 questionType，只标记 needsHumanReview。
 *
 * 学科无关（仅对 math 生效；其余学科直接返回 false）。
 */

/** 主观题关键词。 */
const SUBJECTIVE_MARKERS = [
  '证明', '求证', '计算', '解：', '解答', '过程', '推导',
  '求', '设', '当且仅当', '由题意', '化简',
];

/** 公式/符号特征（常见数学符号）。 */
const FORMULA_SYMBOLS = ['=', '≥', '≤', '≠', '√', 'π', '∑', '∫', '±', '∞', '→'];

export interface MathSubjectiveDetection {
  isLikelySubjective: boolean;
  reason: string;
}

/**
 * 检测数学主观题结构。
 * 规则（满足任意 → isLikelySubjective=true）：
 *   - questionText > 80 字符
 *   - 包含计算/证明关键词
 *   - 包含公式符号
 *   - visualElements 含 graph/coordinate/diagram
 */
export function detectMathSubjectiveStructure(input: {
  subject?: string;
  questionText: string;
  visualElements?: string[];
}): MathSubjectiveDetection {
  // 仅数学学科触发
  if (input.subject !== 'math') {
    return { isLikelySubjective: false, reason: '' };
  }

  const text = input.questionText ?? '';
  const elements = input.visualElements ?? [];

  if (text.trim().length > 80) {
    return { isLikelySubjective: true, reason: '题干超过 80 字符，疑似主观题' };
  }
  if (SUBJECTIVE_MARKERS.some((m) => text.includes(m))) {
    return { isLikelySubjective: true, reason: `包含主观题关键词（${SUBJECTIVE_MARKERS.find((m) => text.includes(m))}）` };
  }
  if (FORMULA_SYMBOLS.some((s) => text.includes(s))) {
    return { isLikelySubjective: true, reason: '包含公式符号，疑似计算/证明题' };
  }
  if (elements.some((e) => ['graph', 'coordinate', 'diagram'].includes(e))) {
    return { isLikelySubjective: true, reason: '包含图形元素（graph/coordinate/diagram），疑似图像分析题' };
  }

  return { isLikelySubjective: false, reason: '' };
}
