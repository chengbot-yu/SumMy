import { parseProviderJson } from '../parseJson';

describe('parseProviderJson', () => {
  it('parses plain JSON', () => {
    expect(parseProviderJson('{"a":1}')).toEqual({ a: 1 });
  });

  it('parses markdown fenced JSON', () => {
    const content = '```json\n{"a":1}\n```';
    expect(parseProviderJson(content)).toEqual({ a: 1 });
  });

  it('parses JSON with surrounding text', () => {
    const content = '以下是识别结果：\n{"a":1}\n如有问题请指正。';
    expect(parseProviderJson(content)).toEqual({ a: 1 });
  });

  it('parses nested JSON string', () => {
    const content = '"{\\"a\\":1}"';
    expect(parseProviderJson(content)).toEqual({ a: 1 });
  });

  it('parses final JSON after reasoning text', () => {
    const content = 'thinking... 解析过程...\n答案如下：{"a":1}';
    expect(parseProviderJson(content)).toEqual({ a: 1 });
  });

  it('throws for non-JSON', () => {
    expect(() => parseProviderJson('hello world')).toThrow('无法解析');
  });
});
