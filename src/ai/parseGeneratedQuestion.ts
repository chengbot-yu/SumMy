/**
 * src/ai/parseGeneratedQuestion.ts
 * 从自然语言 AI 输出中提取题目信息。
 * 如果提取失败，保留完整文本作为 questionText，不丢失内容。
 */

export interface GeneratedQuestion {
  questionText: string;
  options: Array<{ label: string; text: string }>;
  answer: string;
  analysis: string;
}

function extractAfterKey(content: string, keys: string[]): string | null {
  for (const key of keys) {
    const idx = content.indexOf(key);
    if (idx >= 0) {
      return content.slice(idx + key.length).trim();
    }
  }
  return null;
}

export function parseGeneratedQuestion(content: string): GeneratedQuestion {
  const trimmed = content.trim();

  const options: Array<{ label: string; text: string }> = [];
  const optionRegex = /(?:^|\n)\s*([A-H])[.、．)]\s*(.+)/g;
  let m: RegExpExecArray | null;
  let firstOptionIndex = -1;
  while ((m = optionRegex.exec(trimmed)) !== null) {
    if (firstOptionIndex < 0) firstOptionIndex = m.index;
    options.push({ label: m[1], text: m[2].trim() });
  }

  let answerRaw = extractAfterKey(trimmed, ['答案：', '答案:', '答案：', '答案： ']);
  const analysisRaw = extractAfterKey(trimmed, ['解析：', '解析:', '解析：', '解析： ']);
  if (answerRaw) {
    for (const key of ['解析：', '解析:', '解析：']) {
      const idx = answerRaw.indexOf(key);
      if (idx >= 0) {
        answerRaw = answerRaw.slice(0, idx).trim();
        break;
      }
    }
  }

  let questionText = trimmed;
  if (firstOptionIndex >= 0) {
    questionText = trimmed.slice(0, firstOptionIndex).trim();
  } else if (answerRaw) {
    const answerIndex = trimmed.lastIndexOf(answerRaw);
    questionText = trimmed.slice(0, answerIndex).trim();
  }

  return {
    questionText: questionText || trimmed,
    options,
    answer: answerRaw ?? '',
    analysis: analysisRaw ?? '',
  };
}
