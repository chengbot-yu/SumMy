/**
 * src/ai/mathFormat.ts
 * 轻量数学公式格式化（无 KaTeX / LaTeX 引擎）。
 * 用于 PDF / 文本中替换常见的 LaTeX 记号，避免显示原始 a_n、S_n、(-1)^n。
 */

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  n: 'ₙ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ',
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  n: 'ⁿ', '+': '⁺', '-': '⁻', '(': '⁽', ')': '⁾',
};

export function formatMathForPlainText(text: string): string {
  let out = text;
  // $...$ -> 去掉 $ 并应用 sub/sup
  out = out.replace(/\$([^$]+)\$/g, (_, inner: string) => {
    return inner
      .replace(/(\w)_\{?([0-9ni jk]+)\}?/g, (_, base: string, sub: string) => `${base}${sub.split('').map((c) => SUBSCRIPT_MAP[c] ?? c).join('')}`)
      .replace(/(\w)\^\{?([0-9n+\-()]+)\}?/g, (_, base: string, sup: string) => `${base}${sup.split('').map((c) => SUPERSCRIPT_MAP[c] ?? c).join('')}`);
  });
  // 常见裸记号：a_n, S_n, (-1)^n
  out = out
    .replace(/([A-Za-z])_\{?([0-9ni jk]+)\}?/g, (_, base: string, sub: string) => `${base}${sub.split('').map((c) => SUBSCRIPT_MAP[c] ?? c).join('')}`)
    .replace(/\(-1\)\^\{?([0-9n+\-()]+)\}?/g, (_, sup: string) => `(-1)${sup.split('').map((c) => SUPERSCRIPT_MAP[c] ?? c).join('')}`);
  return out;
}

export function formatMathForHtml(text: string): string {
  let out = text;
  // $...$ -> <i>...</i> with sub/sup
  out = out.replace(/\$([^$]+)\$/g, (_, inner: string) => {
    const formatted = inner
      .replace(/([A-Za-z0-9])_\{?([0-9ni jk]+)\}?/g, (_, base: string, sub: string) => `${base}<sub>${sub}</sub>`)
      .replace(/([A-Za-z0-9])\^\{?([0-9n+\-()]+)\}?/g, (_, base: string, sup: string) => `${base}<sup>${sup}</sup>`);
    return `<i>${formatted}</i>`;
  });
  // 常见裸记号
  out = out
    .replace(/([A-Za-z0-9])_\{?([0-9ni jk]+)\}?/g, (_, base: string, sub: string) => `${base}<sub>${sub}</sub>`)
    .replace(/\(-1\)\^\{?([0-9n+\-()]+)\}?/g, (_, sup: string) => `(-1)<sup>${sup}</sup>`);
  return out;
}
