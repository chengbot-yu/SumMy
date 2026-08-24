import { parseGeneratedQuestion } from '../parseGeneratedQuestion';

describe('parseGeneratedQuestion', () => {
  it('parses choice question with options and answer', () => {
    const content = `求数列a_n的通项。\nA. 1\nB. 2\nC. 3\nD. 4\n答案：B\n解析：代入即可`;
    const result = parseGeneratedQuestion(content);
    expect(result.questionText).toContain('求数列a_n');
    expect(result.options).toHaveLength(4);
    expect(result.answer).toBe('B');
    expect(result.analysis).toContain('代入');
  });

  it('parses question without options', () => {
    const content = `已知等差数列求前n项和。\n答案：S_n=n^2`;
    const result = parseGeneratedQuestion(content);
    expect(result.questionText).toContain('等差数列');
    expect(result.options).toHaveLength(0);
    expect(result.answer).toContain('S_n');
  });

  it('preserves full text when extraction fails', () => {
    const content = `这是一道自然语言题目，没有选项和答案标记。`;
    const result = parseGeneratedQuestion(content);
    expect(result.questionText).toBe(content);
    expect(result.options).toHaveLength(0);
  });
});
