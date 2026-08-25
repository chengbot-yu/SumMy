/**
 * src/ai/visionBenchmarkValidator.ts
 * 仅用于开发测试的 Vision 输出结构校验工具。
 * 不进入 App 运行流程。
 */

export const VISION_SUBJECTS = ['数学', '日语', '英语', '语文', '政治', '历史', '地理', '未知'] as const;

export interface VisionRecognitionOutput {
  questionText?: unknown;
  options?: unknown;
  studentAnswer?: unknown;
  studentWork?: unknown;
  correctAnswer?: unknown;
  questionType?: unknown;
  subject?: unknown;
  confidence?: unknown;
  difficulty?: unknown;
}

export interface VisionValidationResult {
  valid: boolean;
  errors: string[];
  normalized: Record<string, unknown>;
}

export function validateVisionRecognitionOutput(input: unknown): VisionValidationResult {
  const errors: string[] = [];

  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['JSON 必须是对象'], normalized: {} };
  }

  const raw = input as VisionRecognitionOutput;
  const normalized: Record<string, unknown> = { ...raw };

  // questionText
  if (typeof raw.questionText !== 'string' || raw.questionText.trim().length === 0) {
    errors.push('questionText 为空');
  } else if (raw.questionText.trim().length < 5) {
    errors.push('questionText 过短');
  } else {
    normalized.questionText = raw.questionText.trim();
  }

  // options
  if (raw.options === undefined || raw.options === null) {
    normalized.options = [];
  } else if (!Array.isArray(raw.options)) {
    errors.push('options 必须是数组');
  }

  // confidence
  if (raw.confidence === undefined || raw.confidence === null) {
    normalized.confidence = 0;
  } else if (typeof raw.confidence !== 'number') {
    errors.push('confidence 必须是数字');
  } else if (raw.confidence < 0 || raw.confidence > 1) {
    errors.push('confidence 超出 0-1 范围');
  } else {
    normalized.confidence = raw.confidence;
  }

  // subject
  if (raw.subject !== undefined && raw.subject !== null) {
    if (typeof raw.subject !== 'string' || !(VISION_SUBJECTS as readonly string[]).includes(raw.subject)) {
      errors.push('subject 不在支持列表中');
    }
  } else {
    normalized.subject = '未知';
  }

  return { valid: errors.length === 0, errors, normalized };
}
