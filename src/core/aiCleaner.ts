/**
 * src/core/aiCleaner.ts —— AI 输出格式化/清洗层。
 *
 * 用途：展示层清洗 DeepSeek 返回的内容：
 *   1. 删除 JSON 外层符号 { } [ ] 与引号
 *   2. 删除无意义转义符（\n \t）
 *   3. 修复常见 OCR/模型乱码（c0sA→cosA, Inin/Inn→因此）
 *   4. 保留数学公式（cosA, sin2B, π/2, B+C=π/2 等）
 *   5. 移除推测性、不确定性措辞（通常/可能/根据经验/应该是 等）
 *
 * 纯函数，便于单元测试。不改数据库，不改 DeepSeek Prompt。
 */

/** 乱码修复映射：模型/OCR 常见错误 → 正确文本。 */
const MOJIBAKE_FIXES: Array<[RegExp, string]> = [
  [/\bc0sA\b/g, 'cosA'],
  [/\bc0s/g, 'cos'],
  [/\bsin2B\b/g, 'sin2B'],
  [/\bInin\b/g, '因此'],
  [/\bInn\b/g, '因此'],
  [/\bTFT\b/g, '因此'], // 常见错认
];

/** 推测性、不确定性措辞：展示时应移除，避免误导。 */
const SPECULATIVE_PHRASES = [
  '可能第二问',
  '根据经验',
  '应该是',
  '可能是',
  '有可能',
  '推测',
  '大概',
  '或许',
  '通常',
];

/**
 * 移除推测性措辞。
 * 对每个短语，若文本中包含则移除（保留其余文本）。
 */
export function removeSpeculativePhrases(text: string): string {
  let result = text;
  for (const phrase of SPECULATIVE_PHRASES) {
    // 全局替换为空
    result = result.split(phrase).join('');
  }
  // 清理因删除产生的多余空白（如 "，通常 " → "，"）
  result = result.replace(/，\s+/g, '，').replace(/。\s+/g, '。').replace(/、\s+/g, '、').replace(/\s{2,}/g, ' ');
  return result.trim();
}

/** 修复 OCR/模型乱码。 */
export function fixMojibake(text: string): string {
  let result = text;
  for (const [pattern, replacement] of MOJIBAKE_FIXES) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

/**
 * 去除 JSON 外层包装符号与引号。
 * 移除 { } [ ] 和 " “ ” ' ' 等字符，但保留数学符号。
 */
export function stripJsonWrappers(text: string): string {
  let result = text;
  // 移除 JSON 花括号/方括号（保留数学中出现的，但多数场景外层包装可安全去除）
  result = result.replace(/^[\s{[]+/, '').replace(/[\s}\]]+$/, '');
  // 移除引号（保留数学公式中可能出现的撇号等）
  result = result.replace(/["“”]/g, '');
  // 移除转义字符
  result = result.replace(/\\n/g, '\n').replace(/\\t/g, ' ').replace(/\\"/g, '"').replace(/\\/g, '');
  return result;
}

/**
 * 综合清洗 AI 文本：JSON 符号 → 乱码修复 → 推测措辞移除 → 修空白。
 * 保留数学公式与换行。
 */
export function cleanAiText(raw: string): string {
  if (!raw) return '';
  let result = raw;
  result = stripJsonWrappers(result);
  result = fixMojibake(result);
  result = removeSpeculativePhrases(result);
  return result.trim();
}

/**
 * 清洗知识点数组：每项去 JSON 残留符号，修复乱码。
 */
export function cleanKnowledgePoints(points: string[]): string[] {
  return points
    .map((p) => cleanAiText(p))
    .filter((p) => p.length > 0);
}
