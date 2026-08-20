/**
 * server/src/features/analysis/errorEvidenceQuality.ts —— 错误证据质量校验（Phase 8.2）。
 *
 * 校验 DeepSeek 返回的 errorEvidence：
 *   - location：必须具体到某一步骤（如"第二步移项"），禁止空泛（"错误位置"/"某处"）
 *   - reason：必须说明为什么错（具体原因），禁止空泛（"因为粗心"/"知识点不足"）
 *   - evidence：必须引用学生答案中的错误部分（与 studentAnswer 有连续 2 字符以上重叠）
 *
 * 低质量证据 → adjustConfidenceWithEvidenceQuality 降低分类置信度并强制人工复核。
 */

export interface ErrorEvidenceItem {
  location: string;
  reason: string;
  evidence: string;
}

export interface ErrorEvidenceQualityResult {
  /** 质量分 0-1（多项取平均）。 */
  score: number;
  /** 是否达标（score >= 0.5）。 */
  valid: boolean;
  /** 具体问题列表（每条带索引，如 "[0] reason 空泛"）。 */
  issues: string[];
}

/** 空泛/禁止的 reason 描述（必须给出具体原因）。 */
export const VAGUE_REASON_PATTERNS: RegExp[] = [
  /因为?粗心/,
  /粗心大意/,
  /知识点不足/,
  /基础知识不(牢|扎实|够)/,
  /概念(不清|模糊|混淆)/,
  /理解不(到?位|足|够)/,
  /没有掌握/,
  /不会做/,
  /马虎/,
  /不仔细/,
  /审题不(清|仔细)/,
];

/** 空泛/占位的 location（必须具体到某一步骤）。 */
export const VAGUE_LOCATION_PATTERNS: RegExp[] = [
  /^错误(位置|地方|之处)$/,
  /^某(处|步|位置)$/,
  /^xxx$/i,
  /^第一步$/,
  /^整题$/,
];

/** 提取字符串中是否含公共子串（长度 >= minLen）。 */
function sharesSubstring(a: string, b: string, minLen = 2): boolean {
  if (a.length < minLen || b.length < minLen) return false;
  for (let i = 0; i <= a.length - minLen; i++) {
    const sub = a.slice(i, i + minLen);
    if (b.includes(sub)) return true;
  }
  return false;
}

/** 校验 errorEvidence 质量。studentAnswer 可选：提供时校验 evidence 是否引用学生答案。
 *
 * 规则（禁止空泛描述，违反即整项 0 分）：
 *   - reason 命中空泛描述（"因为粗心"/"知识点不足"）→ 整项 0 分
 *   - location 为空/过短/空泛 → 整项 0 分
 *   - evidence 为空 → 整项 0 分
 *   - evidence 未引用学生答案（可检查时）→ 扣 25%（0.75 分）
 *   - 其余 → 1 分
 */
export function validateErrorEvidenceQuality(
  evidence: ErrorEvidenceItem[] | undefined,
  studentAnswer?: string | null,
): ErrorEvidenceQualityResult {
  if (!evidence || evidence.length === 0) {
    return { score: 0, valid: false, issues: ['缺少 errorEvidence'] };
  }

  const issues: string[] = [];
  const itemScores: number[] = [];
  const sa = studentAnswer?.trim() ?? '';
  const checkReference = sa.length >= 2;

  for (const [idx, item] of evidence.entries()) {
    const loc = (item.location ?? '').trim();
    const reason = (item.reason ?? '').trim();
    const ev = (item.evidence ?? '').trim();

    // ── 禁止项：任一核心字段违规 → 整项 0 分 ──
    let fatal = '';
    if (!loc) fatal = `[${idx}] location 为空`;
    else if (loc.length < 2) fatal = `[${idx}] location 过短（需具体步骤，如"第二步移项"）`;
    else if (VAGUE_LOCATION_PATTERNS.some((p) => p.test(loc))) fatal = `[${idx}] location 空泛（"${loc}"），需具体到某一步骤`;

    if (!fatal && !reason) fatal = `[${idx}] reason 为空`;
    else if (!fatal && reason.length < 4) fatal = `[${idx}] reason 过短（需说明为什么错）`;
    else if (!fatal && VAGUE_REASON_PATTERNS.some((p) => p.test(reason))) fatal = `[${idx}] reason 空泛（如"因为粗心"），需给出具体原因`;

    if (!fatal && !ev) fatal = `[${idx}] evidence 为空`;

    if (fatal) {
      issues.push(fatal);
      itemScores.push(0);
      continue;
    }

    // ── 合格项评分 ──
    let score = 1;
    if (ev.length < 2) {
      // 单字符证据：只有等于学生答案原文才算引用成功（如选择题 A/B）
      if (sa.length > 0 && ev === sa) {
        score = 1;
      } else {
        issues.push(`[${idx}] evidence 过短（需引用学生答案中的错误部分）`);
        score = 0.75;
      }
    } else if (checkReference && !sharesSubstring(ev, sa)) {
      issues.push(`[${idx}] evidence 未引用学生答案内容（建议直接引用错误步骤原文）`);
      score = 0.75;
    }

    itemScores.push(score);
  }

  const avg = itemScores.reduce((s, v) => s + v, 0) / itemScores.length;
  return { score: Math.round(avg * 100) / 100, valid: avg >= 0.5, issues };
}

/** 证据质量调整：低质量 → 分类置信度减半（保底下限 0.1）并强制人工复核。 */
export function adjustConfidenceWithEvidenceQuality(
  errorConfidence: number,
  evidenceQuality: ErrorEvidenceQualityResult,
): { errorConfidence: number; needsReview: boolean } {
  if (evidenceQuality.valid) {
    return { errorConfidence, needsReview: errorConfidence < 0.5 };
  }
  const adjusted = Math.max(0.1, errorConfidence * 0.5);
  return { errorConfidence: Math.round(adjusted * 100) / 100, needsReview: true };
}

// ─────────────────────────────────────────────────────────────
// Phase 8.3：evaluateEvidenceQuality —— 0-100 综合评分
//
// 四维度（各 25 分）：
//   location      具体程度（具体到步骤）
//   reason        具体程度（说明为什么错，禁止空泛）
//   evidence      引用程度（引用学生答案原文）
//   avoidMethod   可执行程度（可操作的具体建议，禁止"多练习"）
// score < 60 → needsReview=true
// ─────────────────────────────────────────────────────────────

/** 空泛/不可执行的 avoidMethod 描述。 */
export const VAGUE_AVOID_METHOD_PATTERNS: RegExp[] = [
  /多练习/,
  /多做题/,
  /认真学习/,
  /仔细(一点|些)/,
  /下次注意/,
  /加油/,
  /多看书/,
];

export interface EvidenceDimensionScores {
  location: number;    // 0-25
  reason: number;      // 0-25
  evidence: number;    // 0-25
  avoidMethod: number; // 0-25
}

export interface EvidenceEvaluationResult {
  /** 总分 0-100。 */
  score: number;
  /** score < 60 → 需要人工复核。 */
  needsReview: boolean;
  dimensions: EvidenceDimensionScores;
  issues: string[];
}

export interface EvaluateEvidenceInput {
  errorEvidence?: ErrorEvidenceItem[];
  avoidMethod?: string;
  studentAnswer?: string | null;
}

/** 维度评分：给定项目集合与判定函数，返回 0-25 平均分（无项目 → 0）。 */
function dimensionScore(items: ErrorEvidenceItem[], judge: (item: ErrorEvidenceItem) => boolean): number {
  if (items.length === 0) return 0;
  const total = items.reduce((s, item) => s + (judge(item) ? 25 : 0), 0);
  return total / items.length;
}

/** location 是否具体（非空、长度>=2、非空泛）。 */
function isLocationSpecific(loc: string): boolean {
  const l = loc.trim();
  return l.length >= 2 && !VAGUE_LOCATION_PATTERNS.some((p) => p.test(l));
}

/** reason 是否具体（非空、长度>=4、非空泛）。 */
function isReasonSpecific(reason: string): boolean {
  const r = reason.trim();
  return r.length >= 4 && !VAGUE_REASON_PATTERNS.some((p) => p.test(r));
}

/** evidence 是否引用学生答案（共享子串或等于原文；无法检查时按存在即合格）。 */
function isEvidenceReferencing(ev: string, sa: string): boolean {
  const e = ev.trim();
  if (!e) return false;
  if (e.length < 2) return sa.length > 0 && e === sa;
  if (sa.length < 2) return true; // 学生答案太短无法检查引用
  return sharesSubstring(e, sa);
}

/** avoidMethod 是否可执行（非空、长度>=6、非空泛）。 */
function isAvoidMethodActionable(am: string): boolean {
  const a = am.trim();
  return a.length >= 6 && !VAGUE_AVOID_METHOD_PATTERNS.some((p) => p.test(a));
}

/**
 * 0-100 综合证据质量评分（Phase 8.3）。
 * 四维度各 25 分；score < 60 → needsReview=true。
 */
export function evaluateEvidenceQuality(input: EvaluateEvidenceInput): EvidenceEvaluationResult {
  const items = input.errorEvidence ?? [];
  const issues: string[] = [];
  const sa = input.studentAnswer?.trim() ?? '';
  const avoidMethod = input.avoidMethod?.trim() ?? '';

  if (items.length === 0) {
    issues.push('缺少 errorEvidence');
  }
  for (const [idx, item] of items.entries()) {
    if (!isLocationSpecific(item.location ?? '')) {
      issues.push(`[${idx}] location 不够具体（需具体到步骤）`);
    }
    if (!isReasonSpecific(item.reason ?? '')) {
      issues.push(`[${idx}] reason 不够具体或为空泛描述（禁止"因为粗心"/"知识点不足"）`);
    }
    if (!isEvidenceReferencing(item.evidence ?? '', sa)) {
      issues.push(`[${idx}] evidence 未引用学生答案内容`);
    }
  }
  if (!isAvoidMethodActionable(avoidMethod)) {
    issues.push('avoidMethod 缺失或不可执行（需给出可操作建议，禁止"多练习"/"认真学习"）');
  }

  const location = dimensionScore(items, (item) => isLocationSpecific(item.location ?? ''));
  const reason = dimensionScore(items, (item) => isReasonSpecific(item.reason ?? ''));
  const evidence = dimensionScore(items, (item) => isEvidenceReferencing(item.evidence ?? '', sa));
  const avoid = isAvoidMethodActionable(avoidMethod) ? 25 : 0;

  const score = Math.round(location + reason + evidence + avoid);
  return {
    score,
    needsReview: score < 60,
    dimensions: { location, reason, evidence, avoidMethod: avoid },
    issues,
  };
}
