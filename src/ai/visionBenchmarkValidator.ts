/**
 * src/ai/visionBenchmarkValidator.ts
 * 仅用于开发测试的 Vision 输出结构校验工具。
 * 不进入 App 运行流程。
 */

export const VISION_SUBJECTS = ['数学', '日语', '英语', '语文', '政治', '历史', '地理', '未知'] as const;

export const VISION_BENCHMARK_SUBJECTS = ['chinese', 'math', 'foreign_language', 'politics', 'history', 'geography'] as const;
export const VISION_BENCHMARK_TYPES = ['choice', 'fill_blank', 'reading', 'proof', 'calculation', 'mixed', 'analysis'] as const;

const SUBJECT_CN_TO_EN: Record<string, string> = {
  '历史': 'history',
  '数学': 'math',
  '地理': 'geography',
  '政治': 'politics',
  '语文': 'chinese',
  '英语': 'foreign_language',
  '日语': 'foreign_language',
};

export function normalizeVisionSubject(subject: unknown): string {
  if (typeof subject !== 'string') return '未知';
  const trimmed = subject.trim();
  if ((VISION_BENCHMARK_SUBJECTS as readonly string[]).includes(trimmed)) return trimmed;
  return SUBJECT_CN_TO_EN[trimmed] ?? trimmed;
}
export const VISION_BENCHMARK_IMAGE_TYPES = ['normal', 'chart', 'map', 'contour_map', 'weather_chart', 'diagram', 'formula', 'table'] as const;

export interface VisionRecognitionOutput {
  questionText?: unknown;
  diagramType?: unknown;
  diagramDescription?: unknown;
  hint?: unknown;
  options?: unknown;
  studentAnswer?: unknown;
  studentWork?: unknown;
  correctAnswer?: unknown;
  answer?: unknown;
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

  // 安全顶层归一化：仅允许“单元素对象数组”解包为对象
  if (Array.isArray(input)
    && input.length === 1
    && input[0] !== null
    && typeof input[0] === 'object'
    && !Array.isArray(input[0])) {
    input = input[0];
  }

  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['JSON 必须是对象'], normalized: {} };
  }

  const raw = input as VisionRecognitionOutput;
  const normalized: Record<string, unknown> = { ...raw };

    // questionText
  if (typeof raw.questionText !== 'string' || raw.questionText.trim().length === 0) {
    errors.push('questionText 为空');
    normalized.questionText = '';
  } else if (raw.questionText.trim().length < 5) {
    errors.push('questionText 过短');
    normalized.questionText = raw.questionText.trim();
  } else {
    normalized.questionText = raw.questionText.trim();
  }

  // 图示字段：安全默认 + 枚举校验
  const DIAGRAM_TYPES = ['none', 'map', 'chart', 'table', 'diagram', 'image'];
  if (raw.diagramType === undefined || raw.diagramType === null || raw.diagramType === '') {
    normalized.diagramType = 'none';
  } else if (typeof raw.diagramType !== 'string' || !DIAGRAM_TYPES.includes(raw.diagramType)) {
    errors.push('diagramType 非法');
    normalized.diagramType = 'none';
  } else {
    normalized.diagramType = raw.diagramType;
  }
  normalized.diagramDescription = typeof raw.diagramDescription === 'string' ? raw.diagramDescription.trim() : '';
  normalized.hint = typeof raw.hint === 'string' ? raw.hint.trim() : '';

  // options：数组 / "A.xxx B.xxx" 字符串统一为 string[]
  let options: string[] = [];
  if (raw.options === undefined || raw.options === null) {
    options = [];
  } else if (Array.isArray(raw.options)) {
    options = raw.options.map((o) => (typeof o === 'string' ? o : JSON.stringify(o)));
  } else if (typeof raw.options === 'string') {
    const matches = Array.from(raw.options.matchAll(/([A-H])[.、．)]\s*([^\n]+)/g));
    options = matches.map((m) => `${m[1]}. ${m[2].trim()}`);
    if (options.length === 0) {
      options = [raw.options.trim()];
    }
  } else {
    // 其他类型（对象/数字等）安全兜底，避免 validator crash
    options = [JSON.stringify(raw.options)];
  }
  normalized.options = options;

  // answer
  if (raw.answer === undefined || raw.answer === null) {
    normalized.answer = '';
  } else {
    normalized.answer = typeof raw.answer === 'string' ? raw.answer : JSON.stringify(raw.answer);
  }

  // confidence：number / "0.8" / "80%" 统一为 0~1 number
  if (raw.confidence === undefined || raw.confidence === null) {
    normalized.confidence = 0;
  } else {
    let num = Number.NaN;
    if (typeof raw.confidence === 'number') {
      num = raw.confidence;
    } else if (typeof raw.confidence === 'string') {
      const s = raw.confidence.replace(/[\u00A0\u2003\u2009]/g, ' ').trim();
      const percentMatch = s.match(/^([+-]?\d+(?:\.\d+)?)\s*[%％]$/);
      if (percentMatch) {
        num = Number(percentMatch[1]) / 100;
      } else {
        num = Number(s);
      }
    }
    if (!Number.isFinite(num)) {
      errors.push('confidence 必须是数字');
      normalized.confidence = 0;
    } else if (num < 0 || num > 1) {
      errors.push('confidence 超出 0-1 范围');
      normalized.confidence = 0;
    } else {
      normalized.confidence = num;
    }
  }

  // subject
  if (raw.subject !== undefined && raw.subject !== null) {
    const subjectOk = typeof raw.subject === 'string'
      && ((VISION_SUBJECTS as readonly string[]).includes(raw.subject)
        || (VISION_BENCHMARK_SUBJECTS as readonly string[]).includes(raw.subject)
        || normalizeVisionSubject(raw.subject) !== raw.subject);
    if (!subjectOk) {
      errors.push('subject 不在支持列表中');
    } else {
      normalized.subject = normalizeVisionSubject(raw.subject);
    }
  } else {
    normalized.subject = '未知';
  }

  return { valid: errors.length === 0, errors, normalized };
}

export interface GoldenBenchmarkCase {
  id: string;
  subject: string;
  type: string;
  image: string;
  expected: {
    questionText: string;
    options?: unknown[];
    answer?: string;
    explanation?: string;
    knowledgePoint?: string;
  };
  metadata?: Record<string, unknown>;
}

export interface GoldenCaseValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateGoldenCase(input: unknown): GoldenCaseValidationResult {
  const errors: string[] = [];

  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['Golden case 必须是对象'] };
  }
  const c = input as Record<string, unknown>;
  if (typeof c.id !== 'string' || c.id.trim() === '') errors.push('id 缺失');
  if (typeof c.image !== 'string' || c.image.trim() === '') errors.push('image 缺失');
  if (typeof c.subject !== 'string' || !(VISION_BENCHMARK_SUBJECTS as readonly string[]).includes(c.subject)) {
    errors.push('subject 非法');
  }
  if (typeof c.type !== 'string' || !(VISION_BENCHMARK_TYPES as readonly string[]).includes(c.type)) {
    errors.push('type 非法');
  }
  if (c.expected === null || typeof c.expected !== 'object' || Array.isArray(c.expected)) {
    errors.push('expected 缺失');
  } else {
    const exp = c.expected as Record<string, unknown>;
    if (typeof exp.questionText !== 'string' || exp.questionText.trim() === '') {
      errors.push('expected.questionText 缺失');
    }
  }

  if (c.metadata !== undefined && c.metadata !== null) {
    if (typeof c.metadata !== 'object' || Array.isArray(c.metadata)) {
      errors.push('metadata 必须是对象');
    } else {
      const meta = c.metadata as Record<string, unknown>;
      if (meta.imageType !== undefined && meta.imageType !== null) {
        if (typeof meta.imageType !== 'string' || !(VISION_BENCHMARK_IMAGE_TYPES as readonly string[]).includes(meta.imageType)) {
          errors.push('metadata.imageType 非法');
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export interface CoverageSummary {
  totalCases: number;
  bySubject: Record<string, number>;
  coveredSubjects: number;
  totalSupportedSubjects: number;
  coveragePercentage: number;
}

export function getCoverageSummary(cases: unknown[]): CoverageSummary {
  const bySubject: Record<string, number> = {};
  for (const c of cases) {
    const s = (c as Record<string, unknown>)?.subject;
    if (typeof s === 'string') {
      bySubject[s] = (bySubject[s] ?? 0) + 1;
    }
  }
  const coveredSubjects = Object.keys(bySubject).filter((s) => bySubject[s] > 0).length;
  const totalSupportedSubjects = VISION_BENCHMARK_SUBJECTS.length;
  return {
    totalCases: cases.length,
    bySubject,
    coveredSubjects,
    totalSupportedSubjects,
    coveragePercentage: totalSupportedSubjects > 0 ? Math.round((coveredSubjects / totalSupportedSubjects) * 1000) / 10 : 0,
  };
}
