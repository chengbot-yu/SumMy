import { formatMathForPlainText, formatMathForHtml } from '../mathFormat';

describe('mathFormat', () => {
  it('converts a_n to subscript in plain text', () => {
    expect(formatMathForPlainText('求 a_n 的通项')).toBe('求 aₙ 的通项');
  });

  it('converts S_n to subscript in HTML', () => {
    expect(formatMathForHtml('$S_n$')).toContain('<sub>n</sub>');
  });

  it('converts (-1)^n to superscript', () => {
    expect(formatMathForPlainText('(-1)^n')).toBe('(-1)ⁿ');
  });

  it('keeps normal text unchanged', () => {
    expect(formatMathForPlainText('普通题目')).toBe('普通题目');
  });
});
