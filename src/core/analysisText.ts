/**
 * core/analysisText.ts —— 从 analysis_result 提取"详细解析"正文。
 *
 * analysis_result 可能是：
 *   - JSON 对象（含 knowledgePoints/errorReason/difficulty/analysis）→ 取 .analysis
 *   - 纯文本（旧数据）→ 直接使用
 *   - 空/非法 → 返回空字符串
 *
 * 修复：详情页"详细解析"只显示 analysis 字段，不再显示整个 JSON。
 */

export function extractAnalysisText(raw: string): string {
  if (!raw) return '';
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const analysis = (parsed as Record<string, unknown>).analysis;
      if (typeof analysis === 'string') return analysis;
      return '';
    }
    // 数组或标量：无 analysis 字段，视为无效
    return '';
  } catch {
    // 非 JSON（旧数据纯文本）→ 原样返回
    return raw;
  }
}
