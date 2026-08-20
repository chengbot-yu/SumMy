/**
 * server/src/features/analysis/benchmark/shared.ts —— Benchmark 共享类型与格式化工具（Phase 8.3 TD）。
 *
 * 整理三套 Benchmark 体系（8.1 规则 / 8.2-8.3 真实）中完全重复的类型与工具：
 *   - SubjectStat / ConfusionEntry：8.1 与 8.2 结构完全相同，提取为共享定义
 *   - pct：三个报告模块重复的一行百分比格式化，收敛为共享函数
 * 注：errorClassification.ConfusionEntry 使用更严格的 ErrorPatternType，保持独立。
 */

/** 六科分类统计（单条）。 */
export interface SubjectStat {
  subject: string;
  total: number;
  correct: number;
  accuracy: number; // 0-1
}

/** 错误类型混淆矩阵（单条：期望类型 → 实际类型 计数）。 */
export interface ConfusionEntry {
  expected: string;
  actual: string;
  count: number;
}

/** 百分比格式化（0-1 → "xx%"）。 */
export function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}
