/**
 * src/ai/parseJson.ts
 * 兼容 AI Provider 返回内容的 JSON 提取工具。
 * 支持：
 * - 纯 JSON
 * - Markdown code block
 * - 前后存在说明文字
 * - JSON string 嵌套
 */

export function parseProviderJson(content: string): unknown {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('AI Provider 返回内容为空');
  }

  const candidates: string[] = [];

  // 1. 直接尝试原始内容
  candidates.push(trimmed);

  // 2. 去掉 ```json / ``` 代码块
  const fence = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  if (fence !== trimmed) {
    candidates.push(fence);
  }

  // 3. 提取第一个 { ... } 或 [ ... ]
  const objectMatch = trimmed.match(/\{[\s\S]*\}/);
  if (objectMatch) candidates.push(objectMatch[0].trim());
  const arrayMatch = trimmed.match(/\[[\s\S]*\]/);
  if (arrayMatch) candidates.push(arrayMatch[0].trim());

  let lastError = '';
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      // 嵌套 JSON string，例如 "{\"questions\":[]}"
      if (typeof parsed === 'string') {
        const nested = parsed.trim();
        if (nested.startsWith('{') || nested.startsWith('[')) {
          try {
            return JSON.parse(nested);
          } catch (err) {
            lastError = err instanceof Error ? err.message : String(err);
          }
        }
      }
      return parsed;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      // 尝试下一个候选
    }
  }

  throw new Error(`AI Provider 返回内容无法解析为 JSON${lastError ? `：${lastError}` : ''}`);
}
