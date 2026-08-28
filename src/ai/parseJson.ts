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

  // 4. 兼容 reasoning/analysis + final JSON：从后向前提取平衡的 JSON 对象
  const startIndices = [...trimmed.matchAll(/\{/g)].map((m) => m.index!).reverse();
  for (const start of startIndices) {
    let depth = 0;
    for (let i = start; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          candidates.push(trimmed.slice(start, i + 1).trim());
          break;
        }
      }
    }
  }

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
