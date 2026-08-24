import { parseExamText } from '../examTextParser';

const template = `题目:\n求数列a_n通项\n题型:\ncalculation\n选项:\nA. 1\nB. 2\n答案:\nA\n解析:\n使用公式`;

describe('parseExamText', () => {
  it('parses standard template', () => {
    const result = parseExamText(template);
    expect(result.questionText).toContain('a_n');
    expect(result.questionType).toBe('calculation');
    expect(result.options).toHaveLength(2);
    expect(result.answer).toBe('A');
  });

  it('handles extra spaces', () => {
    const spaced = `题目:  变式题  \n题型: choice  \n答案: A  \n解析: x`;
    const result = parseExamText(spaced);
    expect(result.questionText).toBe('变式题');
    expect(result.questionType).toBe('choice');
    expect(result.answer).toBe('A');
  });

  it('throws when required field missing', () => {
    expect(() => parseExamText('题目:\nx\n题型:\nchoice\n')).toThrow('AI生成格式异常');
  });

  it('handles small explanation before template', () => {
    const withIntro = `以下是生成题目：\n${template}`;
    const result = parseExamText(withIntro);
    expect(result.questionText).toContain('a_n');
  });
});
