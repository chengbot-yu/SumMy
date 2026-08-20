/**
 * server/src/features/analysis/errorClassification.ts —— 错因分类系统（Phase 8.1）。
 *
 * 将错题分类为知识性错误类型，供前端"AI 错误诊断"展示与推荐系统使用。
 * 六科统一，无单科分支。规则 + DeepSeek 结果融合：
 *   - 优先用 DeepSeek 的 structuredKnowledgePoints.category / errorPatterns 信号
 *   - 规则兜底（关键词 + 答案对比）
 */

export type ErrorPatternType =
  | 'MISCONCEPTION'      // 概念理解错误
  | 'CALCULATION_ERROR'  // 计算错误
  | 'KNOWLEDGE_GAP'      // 知识漏洞（未掌握）
  | 'READING_ERROR'      // 阅读/审题错误
  | 'METHOD_ERROR'       // 方法/思路错误
  | 'CARELESS_ERROR'     // 粗心错误
  | 'UNKNOWN';

export interface ErrorPattern {
  type: ErrorPatternType;
  confidence: number; // 0-1
  reason: string;
  errorConfidence?: number; // Phase 8.1：分类置信度（>=0.8 high, 0.5-0.8 medium, <0.5 low）
  needsReview?: boolean;    // Phase 8.1：低置信时建议人工确认
}

export interface ErrorClassificationInput {
  subject?: string;
  questionText: string;
  studentAnswer: string;
  correctAnswer?: string | null;
  analysis?: string;
  /** DeepSeek 输出信号（可选，用于融合）。 */
  structuredKnowledgePoints?: Array<{ name?: string; category?: string; confidence?: number }>;
  errorPatterns?: string[];
}

/** 中文标签（前端展示）。 */
export const ERROR_TYPE_LABELS: Record<ErrorPatternType, string> = {
  MISCONCEPTION: '概念理解错误',
  CALCULATION_ERROR: '计算错误',
  KNOWLEDGE_GAP: '知识漏洞',
  READING_ERROR: '阅读/审题错误',
  METHOD_ERROR: '方法/思路错误',
  CARELESS_ERROR: '粗心错误',
  UNKNOWN: '无法确定',
};

/** 规则信号：关键词 → 错误类型。 */
const KEYWORD_SIGNALS: Array<{ type: ErrorPatternType; keywords: string[] }> = [
  { type: 'CALCULATION_ERROR', keywords: ['计算', '运算', '算错', '求值错误', '数值'] },
  { type: 'READING_ERROR', keywords: ['审题', '漏看', '理解错题意', '阅读', '没看清', '忽略了题干'] },
  { type: 'METHOD_ERROR', keywords: ['方法', '思路', '解法', '技巧', '方向错'] },
  { type: 'MISCONCEPTION', keywords: ['概念', '混淆', '理解错误', '定义', '误区'] },
  { type: 'CARELESS_ERROR', keywords: ['粗心', '笔误', '抄错', '马虎'] },
  { type: 'KNOWLEDGE_GAP', keywords: ['未掌握', '不会', '知识盲区', '缺乏', '没学过'] },
];

/** 从错误原因文本提取信号。 */
function detectFromText(text: string): { type: ErrorPatternType; confidence: number } | null {
  if (!text) return null;
  for (const signal of KEYWORD_SIGNALS) {
    for (const kw of signal.keywords) {
      if (text.includes(kw)) {
        return { type: signal.type, confidence: 0.6 };
      }
    }
  }
  return null;
}

/** 答案对比：短答案不同 → 粗心；长答案完全无关 → 知识漏洞。 */
function detectFromAnswerDiff(input: ErrorClassificationInput): { type: ErrorPatternType; confidence: number } | null {
  if (!input.correctAnswer) return null;
  const sa = input.studentAnswer.trim();
  const ca = input.correctAnswer.trim();
  if (!sa || !ca) return null;
  // 短答案且不同（如 A vs B、x=6 vs x=7）→ 粗心/笔误
  if (sa !== ca && sa.length <= 3 && ca.length <= 3) {
    return { type: 'CARELESS_ERROR', confidence: 0.5 };
  }
  // 长答案完全无关（无任何共同字符）→ 知识漏洞
  if (sa.length > 3 && ca.length > 3) {
    const overlap = [...sa].filter((ch) => ca.includes(ch)).length;
    if (overlap === 0) {
      return { type: 'KNOWLEDGE_GAP', confidence: 0.5 };
    }
  }
  return null;
}

/**
 * 三层评分模型：
 *   Layer1：结构化信号（DeepSeek category）— 权重 0.5
 *   Layer2：文本分析（关键词）— 权重 0.3
 *   Layer3：答案差异分析 — 权重 0.2
 *
 * errorConfidence = layer1*0.5 + layer2*0.3 + layer3*0.2
 */
const LAYER_WEIGHTS = { structured: 0.5, text: 0.3, answerDiff: 0.2 } as const;

/** 从结构化信号获取置信度。 */
function layer1Structured(input: ErrorClassificationInput): { type: ErrorPatternType; confidence: number } {
  // category → type 映射
  const categories = (input.structuredKnowledgePoints ?? []).map((s) => s.category).filter((c): c is string => !!c);

  if (categories.some((c) => c === 'calculation' || c === 'formula')) return { type: 'CALCULATION_ERROR', confidence: 0.9 };
  if (categories.some((c) => c === 'concept')) return { type: 'MISCONCEPTION', confidence: 0.85 };
  if (categories.some((c) => c === 'memory')) return { type: 'KNOWLEDGE_GAP', confidence: 0.8 };
  if (categories.some((c) => c === 'reading')) return { type: 'READING_ERROR', confidence: 0.8 };
  if (categories.some((c) => c === 'reasoning' || c === 'method')) return { type: 'METHOD_ERROR', confidence: 0.8 };

  // errorPatterns 文本信号
  const patternsText = (input.errorPatterns ?? []).join(' ');
  const textSignal = detectFromText(patternsText);
  if (textSignal) return textSignal;

  return { type: 'UNKNOWN', confidence: 0 };
}

/** 从分析文本关键词获取置信度。 */
function layer2TextAnalysis(input: ErrorClassificationInput): { type: ErrorPatternType; confidence: number } | null {
  const result = detectFromText(input.analysis ?? '');
  if (result) return result;
  // 无匹配 → 不投票
  return null;
}

/** 从答案差异获取置信度。 */
function layer3AnswerDiff(input: ErrorClassificationInput): { type: ErrorPatternType; confidence: number } | null {
  return detectFromAnswerDiff(input);
}

/**
 * 错因分类：三层评分融合 + errorConfidence。
 * 六科统一，无单科分支。
 *
 * 投票规则：
 *   - Layer1（结构化）有信号时最高优先，直接作为主导类型；
 *   - Layer1 无信号时，Layer2（文本）/Layer3（答案差异）按多数决；
 *   - 所有有投票的层都计入 errorConfidence 加权（0.5/0.3/0.2）；
 *   - 多层同类型时提升置信度；
 *   - errorConfidence < 0.5 → needsReview=true（低置信不强分）。
 */
export function classifyErrorPattern(input: ErrorClassificationInput): ErrorPattern {
  // Layer 1：结构化信号
  const l1 = layer1Structured(input);
  const l1Active = l1.type !== 'UNKNOWN';

  // Layer 2：文本分析
  const l2 = layer2TextAnalysis(input);

  // Layer 3：答案对比
  const l3 = layer3AnswerDiff(input);

  const allVotes = [
    ...(l1Active ? [l1] : []),
    ...(l2 ? [l2] : []),
    ...(l3 ? [l3] : []),
  ];

  // 无任何信号 → UNKNOWN（禁止强行分类）
  if (allVotes.length === 0) {
    return { type: 'UNKNOWN', confidence: 0, errorConfidence: 0, needsReview: true, reason: '无法确定错误类型' };
  }

  // 主导类型：L1 最高优先；否则 L2/L3 多数决（平票取 L2）
  let dominantType: ErrorPatternType;
  let sameTypeCount: number;
  if (l1Active) {
    dominantType = l1.type;
    sameTypeCount = 1 + (l2?.type === l1.type ? 1 : 0) + (l3?.type === l1.type ? 1 : 0);
  } else if (l2 && l3 && l2.type === l3.type) {
    dominantType = l2.type;
    sameTypeCount = 2;
  } else {
    dominantType = (l2 ?? l3)!.type;
    sameTypeCount = 1;
  }

  // errorConfidence 加权计算
  let errorConfidence = 0;
  if (l1Active) errorConfidence += l1.confidence * LAYER_WEIGHTS.structured;
  if (l2) errorConfidence += l2.confidence * LAYER_WEIGHTS.text;
  if (l3) errorConfidence += l3.confidence * LAYER_WEIGHTS.answerDiff;
  // 多层一致时提升 confidence
  if (sameTypeCount >= 3) errorConfidence = Math.min(1, errorConfidence + 0.15);
  else if (sameTypeCount >= 2) errorConfidence = Math.min(1, errorConfidence + 0.05);

  errorConfidence = Math.min(1, Math.max(0, errorConfidence));

  // 低置信时标记人工确认
  const needsReview = errorConfidence < 0.5;

  return {
    type: dominantType,
    confidence: errorConfidence,
    errorConfidence,
    needsReview,
    reason: `基于${allVotes.length > 1 ? '多层信号融合（' + allVotes.map((v) => v.type).join('+') + '）' : '单层信号'}`,
  };
}

// ─────────────────────────────────────────────────────────────
// Phase 8.2：confusion tracking（混淆矩阵跟踪）
//
// 由 Benchmark 驱动：每次评估调用 recordClassificationConfusion(expected, actual)，
// 统计"期望类型 → 实际类型"的错配计数，输出 ERROR_CLASSIFICATION_MATRIX.md。
// 不改变 classifyErrorPattern 行为，不影响生产分析流程。
// ─────────────────────────────────────────────────────────────

export interface ConfusionEntry {
  expected: ErrorPatternType;
  actual: ErrorPatternType;
  count: number;
}

const confusionMatrix = new Map<string, number>();

/** 记录一次分类结果（期望类型 → 实际类型）。 */
export function recordClassificationConfusion(expected: ErrorPatternType, actual: ErrorPatternType): void {
  const key = `${expected}->${actual}`;
  confusionMatrix.set(key, (confusionMatrix.get(key) ?? 0) + 1);
}

/** 读取混淆矩阵（按期望类型、实际类型排序）。 */
export function getClassificationConfusionMatrix(): ConfusionEntry[] {
  return [...confusionMatrix.entries()]
    .map(([key, count]) => {
      const [expected, actual] = key.split('->') as [ErrorPatternType, ErrorPatternType];
      return { expected, actual, count };
    })
    .sort((a, b) => a.expected.localeCompare(b.expected) || a.actual.localeCompare(b.actual));
}

/** 清空混淆矩阵（Benchmark 每次运行前调用）。 */
export function clearClassificationConfusion(): void {
  confusionMatrix.clear();
}

/** 混淆矩阵条目数（测试用）。 */
export function classificationConfusionSize(): number {
  return confusionMatrix.size;
}

/** 格式化混淆矩阵为 Markdown（写入 ERROR_CLASSIFICATION_MATRIX.md）。 */
export function formatClassificationMatrix(): string {
  const entries = getClassificationConfusionMatrix();
  const lines = [
    '# 错误分类混淆矩阵（Phase 8.2）',
    '',
    `> 统计时间：${new Date().toISOString()}`,
    '',
    '| 期望类型 | 实际类型 | 次数 |',
    '| --- | --- | --- |',
  ];
  if (entries.length === 0) {
    lines.push('（暂无数据）');
  } else {
    for (const e of entries) {
      lines.push(`| ${e.expected} | ${e.actual} | ${e.count} |`);
    }
  }
  lines.push('');
  return lines.join('\n');
}
