/**
 * src/ai/examTextParser.ts
 * Exam Generation 固定文本模板解析器。
 * 不依赖 JSON，兼容少量前后说明文字。
 */

export interface ExamTextOutput {
  questionText: string;
  questionType: string;
  options: Array<{ label: string; text: string }>;
  answer: string;
  analysis: string;
}

function extractField(content: string, startKey: string, endKeys: string[]): string | null {
  const startIndex = content.indexOf(startKey);
  if (startIndex < 0) return null;
  let value = content.slice(startIndex + startKey.length);
  let end = value.length;
  for (const endKey of endKeys) {
    const idx = value.indexOf(endKey);
    if (idx >= 0 && idx < end) end = idx;
  }
  return value.slice(0, end).trim();
}

export function parseExamText(content: string): ExamTextOutput {
  const trimmed = content.trim();

  const questionText = extractField(trimmed, '题目:', ['题型:', '选项:', '答案:', '解析:']);
  const questionType = extractField(trimmed, '题型:', ['选项:', '答案:', '解析:']);
  const optionsRaw = extractField(trimmed, '选项:', ['答案:', '解析:']);
  const answer = extractField(trimmed, '答案:', ['解析:']);
  const analysis = extractField(trimmed, '解析:', []);

  if (!questionText || !questionType || !answer) {
    throw new Error('AI生成格式异常，请重新生成');
  }

  const options: Array<{ label: string; text: string }> = [];
  if (optionsRaw) {
    for (const line of optionsRaw.split('\n')) {
      const m = line.trim().match(/^([A-Z])[.、．]\s*(.+)$/);
      if (m) {
        options.push({ label: m[1], text: m[2].trim() });
      }
    }
  }

  return {
    questionText,
    questionType,
    options,
    answer,
    analysis: analysis ?? '',
  };
}
