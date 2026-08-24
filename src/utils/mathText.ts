/**
 * src/utils/mathText.ts —— Phase 12/13.1
 * 轻量 LaTeX → 可读 Unicode/HTML 文本转换。
 * 不引入 KaTeX，保证 RN/HTML/PDF 均能显示。
 */

const GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε',
  theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ',
  phi: 'φ', omega: 'ω', Delta: 'Δ', Sigma: 'Σ', Pi: 'Π',
};

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '(': '⁽', ')': '⁾', 'n': 'ⁿ', 'i': 'ⁱ',
};

const SUBSCRIPTS: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '(': '₍', ')': '₎', 'a': 'ₐ', 'e': 'ₑ',
  'i': 'ᵢ', 'n': 'ₙ', 't': 'ₜ',
};

function replaceGreek(input: string): string {
  return input.replace(/\\[a-zA-Z]+\b/g, (m) => GREEK[m.slice(1)] ?? m);
}

function wrapFractionPart(part: string): string {
  // 简单单项不加括号；包含运算符时加括号
  return /[+\-*/=]/.test(part) && part.length > 1 ? `(${part})` : part;
}

/** OCR 常见下标/上标恢复：仅数学上下文转换 an→aₙ, Sn→Sₙ, n2→n² */
function recoverOcrSubSup(input: string): string {
  return input
    .replace(/\b([abSc])n(?=[=\+\-\/\*\^_,()0-9]|$)/g, (_, c: string) => `${c}${SUBSCRIPTS['n']}`)
    .replace(/\b([A-Za-z])([0-9])\b/g, (_, c: string, d: string) => `${c}${SUPERSCRIPTS[d] ?? d}`);
}

function convertSupSub(input: string): string {
  return input
    .replace(/\^\(([^)]*)\)/g, (_, g: string) => {
      const chars = Array.from(g);
      if (chars.every((c) => SUPERSCRIPTS[c])) return chars.map((c) => SUPERSCRIPTS[c]).join('');
      return `^(${g})`;
    })
    .replace(/\^([0-9n]+)/g, (_, g: string) => Array.from(g).map((c) => SUPERSCRIPTS[c] ?? c).join(''))
    .replace(/_\(([^)]*)\)/g, (_, g: string) => {
      const chars = Array.from(g);
      if (chars.every((c) => SUBSCRIPTS[c])) return chars.map((c) => SUBSCRIPTS[c]).join('');
      return `_(${g})`;
    })
    .replace(/_([0-9a-zA-Z]+)/g, (_, g: string) => Array.from(g).map((c) => SUBSCRIPTS[c] ?? c).join(''));
}

/** 将常见 LaTeX 命令转为可读 Unicode。 */
export function convertLatexToUnicode(input: string | null | undefined): string {
  if (!input) return '';

  let out = input;

  // Phase 14.1：清理残留 $ 与错误转义
  out = out.replace(/\$\$?/g, '').replace(/\\\{/g, '{').replace(/\\\}/g, '}');

  // 分数：\frac{a}{b} -> a/b，仅必要时加括号
  out = out.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => `${wrapFractionPart(a)}/${wrapFractionPart(b)}`);
  // 简单根号
  out = out.replace(/\\sqrt\{([^{}]*)\}/g, '√($1)');
  // 上下标
  out = out.replace(/\^\{([^{}]*)\}/g, '^($1)').replace(/_\{([^{}]*)\}/g, '_($1)');
  out = convertSupSub(out);
  // 运算符
  out = out
    .replace(/\\cdot\b/g, '·')
    .replace(/\\times\b/g, '×')
    .replace(/\\pm\b/g, '±')
    .replace(/\\le\b/g, '≤')
    .replace(/\\ge\b/g, '≥')
    .replace(/\\neq\b/g, '≠')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\infty\b/g, '∞')
    .replace(/\\rightarrow\b/g, '→')
    .replace(/\\leftarrow\b/g, '←')
    .replace(/\\sum\b/g, 'Σ')
    .replace(/\\int\b/g, '∫')
    .replace(/\\log\b/g, 'log')
    .replace(/\\ln\b/g, 'ln')
    .replace(/\\sin\b/g, 'sin')
    .replace(/\\cos\b/g, 'cos')
    .replace(/\\tan\b/g, 'tan');

  out = replaceGreek(out);

  // 清理花括号和反斜杠残留
  out = out
    .replace(/[{}]/g, '')
    .replace(/\\left\b/g, '')
    .replace(/\\right\b/g, '');

  out = recoverOcrSubSup(out);

  return out;
}
