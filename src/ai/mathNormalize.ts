/**
 * src/ai/mathNormalize.ts
 * 数学公式统一格式化：下标、上标、乘除符号。
 */

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  n: 'ₙ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ',
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  n: 'ⁿ', '+': '⁺', '-': '⁻', '(': '⁽', ')': '⁾', '*': '∗',
};

function toSubscript(s: string): string {
  return s.split('').map((c) => SUBSCRIPT_MAP[c] ?? c).join('');
}

function toSuperscript(s: string): string {
  return s.split('').map((c) => SUPERSCRIPT_MAP[c] ?? c).join('');
}

export function normalizeMathText(text: string): string {
  let out = text;

  // 上标：2^(n+1) / (-1)^n / n^2
  out = out.replace(/([A-Za-z0-9)\]])\^\(([^)]+)\)/g, (_, base: string, sup: string) => `${base}⁽${toSuperscript(sup)}⁾`);
  out = out.replace(/([A-Za-z0-9)\]])\^\{?([0-9n]+)\}?/g, (_, base: string, sup: string) => `${base}${toSuperscript(sup)}`);

  // 下标：a_n / S_n / a1 / a10
  out = out.replace(/([A-Za-z])_\{?([0-9nij]+)\}?/g, (_, base: string, sub: string) => `${base}${toSubscript(sub)}`);
  out = out.replace(/([A-Za-z])([0-9]{1,2})(?![0-9])/g, (_, base: string, digits: string) => `${base}${toSubscript(digits)}`);

  // 常见裸下标：Sn, an, bn, cn, Pn, Tn（后跟 = + - * × ÷ 或结尾）
  out = out.replace(/([A-Za-z])([nN])(?=[=+\-*×÷()\s]|$)/g, (_, base: string, n: string) => `${base}ₙ`);

  // 乘除符号
  out = out.replace(/\*/g, '×').replace(/\//g, '÷');

  return out;
}
