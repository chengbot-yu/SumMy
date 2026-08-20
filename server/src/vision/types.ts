/**
 * server/src/vision/types.ts —— Vision 模型结构化输出类型。
 *
 * Model A（视觉模型）输出：描述"图片里有什么"。
 * 不包含教学分析（那是 Model B / DeepSeek 的职责）。
 */

/** 题目类型枚举（高考场景，多学科）。 */
export type QuestionType =
  // 日语（保留旧值）
  | 'grammar'      // 语法选择
  | 'vocabulary'   // 词汇
  | 'reading'      // 阅读理解
  | 'cloze'        // 完形填空
  | 'listening'    // 听力文本
  | 'math'         // 数学（旧值，保留兼容）
  // 数学题型
  | 'choice'       // 选择题
  | 'fill_blank'   // 填空题
  | 'proof'        // 证明题
  | 'calculation'  // 计算题
  | 'graph_analysis' // 图像/函数分析
  | 'math_subjective' // 数学主观题（解答题/证明题/计算题/应用题）
  // 语文题型
  | 'modern_reading'    // 现代文阅读
  | 'classical_chinese' // 文言文
  | 'poetry'            // 诗歌鉴赏
  | 'composition'       // 作文
  // 历史/政治题型
  | 'material_analysis' // 材料分析
  | 'chronology'        // 时间排序
  | 'concept_analysis'  // 概念分析
  | 'concept'           // 概念题
  | 'policy_analysis'   // 政策分析
  // 地理题型
  | 'map_analysis'  // 地图分析
  | 'climate'       // 气候
  | 'regional_analysis' // 区域分析
  | 'other';

/** 选项项。 */
export interface VisionOption {
  label: string;   // A / B / C / D ...
  text: string;
}

/** 编号答案项（一张图含多题时，学生答案列表）。 */
export interface VisionStudentAnswer {
  questionNo: number;
  answer: string;
}

/** 多题模式：单题完整信息。 */
export interface VisionQuestion {
  questionNo?: number;
  questionText: string;
  options: VisionOption[];
  studentAnswer: string | null;
}

/** 学生答案来源（Phase 7.4 新增；Phase 9 修复：增加 none 区分"确认无作答"）。 */
export type AnswerSource =
  | 'handwriting'     // 学生手写
  | 'printed_choice'  // 印刷/圈选答案
  | 'none'            // 图片中确认没有学生作答（区别于 unknown：不是无法判断，而是确实没有）
  | 'unknown';        // 无法确定来源（模型无法判断）

/** Vision 模型结构化输出。 */
export interface VisionOutput {
  /** 题干文字（不包含选项）。 */
  questionText: string;
  /** 选项列表；无选项则为空数组。 */
  options: VisionOption[];
  /** 学生答案（从图片可确认时）；不可见为 null。 */
  studentAnswer: string | null;
  /** 学生手写解题过程（文字化）；不可见为 null。 */
  studentWork: string | null;
  /** 正确答案（从图片可确认时）；不可见为 null。 */
  correctAnswer: string | null;
  /** 题目类型。 */
  questionType: QuestionType;
  /** 学科（可选，多学科支持；如 japanese/chinese/math/history/politics/geography）。 */
  subject?: string;
  /** 数学公式（LaTeX 或文本）；无公式为 null。 */
  formulaText: string | null;
  /** 图片中的视觉元素（如 table/graph）；空数组表示无。 */
  visualElements: string[];
  /** 识别置信度 0-1。 */
  confidence: number;
  /** 多题模式：图片含多道题时的完整题目列表（可选，单题时缺省）。 */
  questions?: VisionQuestion[];
  /** 多题模式：编号答案列表（可选；仅当识别到编号答案但缺题干时使用）。 */
  studentAnswers?: VisionStudentAnswer[];
  /** 识别质量警告（可选）：如图片模糊、部分文字无法确认。低置信度时不阻断分析，仅提示。 */
  recognitionWarnings?: string[];
  // ── Phase 7.4 新增（全部可选）──
  /** 学生答案识别置信度 0-1（可选）。 */
  studentAnswerConfidence?: number;
  /** 学生答案来源（可选）。 */
  answerSource?: AnswerSource;
  /** 是否需要人工复核（可选；答案来源不明或低置信度时为 true）。 */
  needsHumanReview?: boolean;
  /** 是否判定为主观题（可选，数学大题防误判记录）。 */
  isSubjective?: boolean;
  // ── Phase 7.7 续 新增（全部可选）──
  /** 题型判断置信度 0-1（可选；<0.7 时应标记人工确认）。 */
  questionTypeConfidence?: number;
  /** 版面结构分析置信度 0-1（可选；<0.7 时应标记人工确认）。 */
  structureConfidence?: number;
}

/** 校验 Gemini 返回的 JSON 是否为合法 VisionOutput。 */
export function validateVisionOutput(data: unknown): { valid: true; output: VisionOutput } | { valid: false; error: string } {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: '响应不是 JSON 对象' };
  }
  const obj = data as Record<string, unknown>;

  if (typeof obj.questionText !== 'string') {
    return { valid: false, error: 'questionText 缺失或不是字符串' };
  }

  if (!Array.isArray(obj.options)) {
    return { valid: false, error: 'options 缺失或不是数组' };
  }
  for (const opt of obj.options) {
    if (!opt || typeof opt !== 'object') {
      return { valid: false, error: 'options 中存在非法项' };
    }
    const o = opt as Record<string, unknown>;
    if (typeof o.label !== 'string' || typeof o.text !== 'string') {
      return { valid: false, error: 'options 项缺少 label 或 text' };
    }
  }

  const validTypes: QuestionType[] = [
    // 日语/旧值
    'grammar', 'vocabulary', 'reading', 'cloze', 'listening', 'math', 'other',
    // 数学
    'choice', 'fill_blank', 'proof', 'calculation', 'graph_analysis', 'math_subjective',
    // 语文
    'modern_reading', 'classical_chinese', 'poetry', 'composition',
    // 历史/政治
    'material_analysis', 'chronology', 'concept_analysis', 'concept', 'policy_analysis',
    // 地理
    'map_analysis', 'climate', 'regional_analysis',
  ];
  if (!validTypes.includes(obj.questionType as QuestionType)) {
    return { valid: false, error: `questionType 非法: ${String(obj.questionType)}` };
  }

  // 可选：subject 校验（存在时必须是字符串）
  if (obj.subject !== undefined && typeof obj.subject !== 'string') {
    return { valid: false, error: 'subject 必须是字符串' };
  }

  if (typeof obj.confidence !== 'number' || obj.confidence < 0 || obj.confidence > 1) {
    return { valid: false, error: 'confidence 必须是 0-1 数字' };
  }

  if (obj.visualElements !== undefined && !Array.isArray(obj.visualElements)) {
    return { valid: false, error: 'visualElements 必须是数组' };
  }

  // 可选：studentAnswers 校验
  let studentAnswers: VisionStudentAnswer[] | undefined;
  if (obj.studentAnswers !== undefined) {
    if (!Array.isArray(obj.studentAnswers)) {
      return { valid: false, error: 'studentAnswers 必须是数组' };
    }
    studentAnswers = [];
    for (const sa of obj.studentAnswers) {
      const s = sa as Record<string, unknown>;
      if (typeof s.questionNo !== 'number' || typeof s.answer !== 'string') {
        return { valid: false, error: 'studentAnswers 项缺少 questionNo 或 answer' };
      }
      studentAnswers.push({ questionNo: s.questionNo, answer: s.answer });
    }
  }

  // 可选：questions 校验
  let questions: VisionQuestion[] | undefined;
  if (obj.questions !== undefined) {
    if (!Array.isArray(obj.questions)) {
      return { valid: false, error: 'questions 必须是数组' };
    }
    questions = [];
    for (const q of obj.questions) {
      const qObj = q as Record<string, unknown>;
      if (typeof qObj.questionText !== 'string') {
        return { valid: false, error: 'questions 项缺少 questionText' };
      }
      if (!Array.isArray(qObj.options)) {
        return { valid: false, error: 'questions 项 options 必须是数组' };
      }
      questions.push({
        questionNo: typeof qObj.questionNo === 'number' ? qObj.questionNo : undefined,
        questionText: qObj.questionText,
        options: qObj.options as VisionOption[],
        studentAnswer: typeof qObj.studentAnswer === 'string' ? qObj.studentAnswer : null,
      });
    }
  }

  // 可选：recognitionWarnings 校验
  let recognitionWarnings: string[] | undefined;
  if (obj.recognitionWarnings !== undefined) {
    if (!Array.isArray(obj.recognitionWarnings)) {
      return { valid: false, error: 'recognitionWarnings 必须是数组' };
    }
    recognitionWarnings = obj.recognitionWarnings.filter((w) => typeof w === 'string');
  }

  // ── Phase 7.4 新增：studentAnswerConfidence / answerSource / needsHumanReview（可选）──
  let studentAnswerConfidence: number | undefined;
  if (obj.studentAnswerConfidence !== undefined) {
    if (typeof obj.studentAnswerConfidence !== 'number' || obj.studentAnswerConfidence < 0 || obj.studentAnswerConfidence > 1) {
      return { valid: false, error: 'studentAnswerConfidence 必须是 0-1 数字' };
    }
    studentAnswerConfidence = obj.studentAnswerConfidence;
  }

  let questionTypeConfidence: number | undefined;
  if (obj.questionTypeConfidence !== undefined) {
    if (typeof obj.questionTypeConfidence !== 'number' || obj.questionTypeConfidence < 0 || obj.questionTypeConfidence > 1) {
      return { valid: false, error: 'questionTypeConfidence 必须是 0-1 数字' };
    }
    questionTypeConfidence = obj.questionTypeConfidence;
  }

  let structureConfidence: number | undefined;
  if (obj.structureConfidence !== undefined) {
    if (typeof obj.structureConfidence !== 'number' || obj.structureConfidence < 0 || obj.structureConfidence > 1) {
      return { valid: false, error: 'structureConfidence 必须是 0-1 数字' };
    }
    structureConfidence = obj.structureConfidence;
  }

  let answerSource: AnswerSource | undefined;
  if (obj.answerSource !== undefined) {
    if (obj.answerSource !== 'handwriting' && obj.answerSource !== 'printed_choice' && obj.answerSource !== 'none' && obj.answerSource !== 'unknown') {
      return { valid: false, error: 'answerSource 非法' };
    }
    answerSource = obj.answerSource;
  }

  let needsHumanReview: boolean | undefined;
  if (obj.needsHumanReview !== undefined) {
    if (typeof obj.needsHumanReview !== 'boolean') {
      return { valid: false, error: 'needsHumanReview 必须是布尔值' };
    }
    needsHumanReview = obj.needsHumanReview;
  }

  let isSubjective: boolean | undefined;
  if (obj.isSubjective !== undefined) {
    if (typeof obj.isSubjective !== 'boolean') {
      return { valid: false, error: 'isSubjective 必须是布尔值' };
    }
    isSubjective = obj.isSubjective;
  }

  return {
    valid: true,
    output: {
      questionText: obj.questionText,
      options: obj.options as VisionOption[],
      studentAnswer: typeof obj.studentAnswer === 'string' ? obj.studentAnswer : null,
      studentWork: typeof obj.studentWork === 'string' ? obj.studentWork : null,
      correctAnswer: typeof obj.correctAnswer === 'string' ? obj.correctAnswer : null,
      questionType: obj.questionType as QuestionType,
      ...(typeof obj.subject === 'string' ? { subject: obj.subject } : {}),
      formulaText: typeof obj.formulaText === 'string' ? obj.formulaText : null,
      visualElements: Array.isArray(obj.visualElements) ? (obj.visualElements as string[]) : [],
      confidence: obj.confidence,
      ...(questions !== undefined ? { questions } : {}),
      ...(studentAnswers !== undefined ? { studentAnswers } : {}),
      ...(recognitionWarnings !== undefined ? { recognitionWarnings } : {}),
      ...(studentAnswerConfidence !== undefined ? { studentAnswerConfidence } : {}),
      ...(answerSource !== undefined ? { answerSource } : {}),
      ...(needsHumanReview !== undefined ? { needsHumanReview } : {}),
      ...(isSubjective !== undefined ? { isSubjective } : {}),
      ...(questionTypeConfidence !== undefined ? { questionTypeConfidence } : {}),
      ...(structureConfidence !== undefined ? { structureConfidence } : {}),
    },
  };
}
