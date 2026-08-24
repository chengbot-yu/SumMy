import { normalizeMathText } from '../mathNormalize';

describe('normalizeMathText', () => {
  it('converts Sn=n^2+an+b', () => {
    expect(normalizeMathText('Sn=n^2+an+b')).toBe('Sₙ=n²+aₙ+b');
  });

  it('converts an=2n+1', () => {
    expect(normalizeMathText('an=2n+1')).toBe('aₙ=2n+1');
  });

  it('converts Sn=n·2^(n+1)', () => {
    expect(normalizeMathText('Sn=n·2^(n+1)')).toBe('Sₙ=n·2⁽ⁿ⁺¹⁾');
  });

  it('converts (-1)^n', () => {
    expect(normalizeMathText('(-1)^n')).toBe('(-1)ⁿ');
  });
});
