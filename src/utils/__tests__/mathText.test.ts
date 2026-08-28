import { convertLatexToUnicode } from '../mathText';

describe('convertLatexToUnicode', () => {
  it('preserves braces', () => {
    expect(convertLatexToUnicode('\\{1,2\\}')).toContain('{1,2}');
  });

  it('preserves subscripts and superscripts', () => {
    expect(convertLatexToUnicode('a_n^2')).toContain('aₙ');
    expect(convertLatexToUnicode('a_n^2')).toContain('²');
  });

  it('converts fraction and sqrt', () => {
    expect(convertLatexToUnicode('\\frac{1}{2}')).toBe('1/2');
    expect(convertLatexToUnicode('\\sqrt{x}')).toBe('√(x)');
  });
});