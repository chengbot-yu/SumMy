/**
 * server/src/vision/benchmark/benchmarkCases.ts —— Vision Benchmark 测试集（Phase 7.8）。
 *
 * 覆盖用户要求的数学专项场景 + 六科回归。
 * 每个 case 用 mockVisionOutput 模拟 Vision 识别结果（识别后处理链路评估），
 * 或提供 image 路径（真实图片评估，test-assets/vision/）。
 */

import type { VisionBenchmarkCase } from './benchmarkTypes';
import type { VisionOutput } from '../types';

/** 构造最小 VisionOutput。 */
function makeVO(overrides: Partial<VisionOutput>): VisionOutput {
  return {
    questionText: '',
    options: [],
    studentAnswer: null,
    studentWork: null,
    correctAnswer: null,
    questionType: 'other',
    formulaText: null,
    visualElements: [],
    confidence: 0.9,
    ...overrides,
  };
}

export const BENCHMARK_CASES: VisionBenchmarkCase[] = [
  // ── Case 1：数学选择题（真实选项 + 学生圈选 B）──
  {
    id: 'math-choice-1',
    description: '数学选择题：A/B/C/D 选项 + 学生圈选 B',
    subject: 'math',
    expectedQuestionType: 'choice',
    expectedAnswerSource: 'handwriting',
    expectedIsSubjective: false,
    input: {
      mockVisionOutput: makeVO({
        subject: 'math',
        questionType: 'choice',
        questionText: '下列哪个是偶函数？',
        options: [{ label: 'A', text: 'y=x' }, { label: 'B', text: 'y=x²' }, { label: 'C', text: 'y=x³' }, { label: 'D', text: 'y=1/x' }],
        studentAnswer: 'B',
        answerSource: 'handwriting',
        studentAnswerConfidence: 0.95,
        questionTypeConfidence: 0.9,
        structureConfidence: 0.9,
        needsHumanReview: false,
      }),
    },
  },

  // ── Case 2：数学计算大题（含求导/求值/计算过程）──
  {
    id: 'math-calculation-1',
    description: '数学计算大题：求导求值计算过程',
    subject: 'math',
    expectedQuestionType: 'calculation',
    expectedAnswerSource: 'handwriting',
    expectedIsSubjective: true,
    input: {
      mockVisionOutput: makeVO({
        subject: 'math',
        questionType: 'calculation',
        questionText: '已知函数 f(x)=x³-3x²+2x，求 f(x) 的极值点，计算 f(1), f(2), f(3) 的值。',
        studentAnswer: 'x=1, x=2',
        studentWork: '解：f\'(x)=3x²-6x+2，令 f\'(x)=0 得 x=1 或 x=2',
        answerSource: 'handwriting',
        studentAnswerConfidence: 0.92,
        questionTypeConfidence: 0.95,
        structureConfidence: 0.9,
        isSubjective: true,
        needsHumanReview: false,
      }),
    },
  },

  // ── Case 3：数学证明题（含证明/求证）──
  {
    id: 'math-proof-1',
    description: '数学证明题：证明/求证',
    subject: 'math',
    expectedQuestionType: 'proof',
    expectedAnswerSource: 'handwriting',
    expectedIsSubjective: true,
    input: {
      mockVisionOutput: makeVO({
        subject: 'math',
        questionType: 'proof',
        questionText: '证明：当 x>0 时，x + 1/x ≥ 2。求证该不等式成立。',
        studentAnswer: '由均值不等式得证',
        studentWork: '证明：由均值不等式 a+b≥2√(ab)，取 a=x, b=1/x 得证',
        answerSource: 'handwriting',
        studentAnswerConfidence: 0.9,
        questionTypeConfidence: 0.95,
        structureConfidence: 0.9,
        isSubjective: true,
        needsHumanReview: false,
      }),
    },
  },

  // ── Case 4：几何题含 A点/B点/C点（禁止误判选择题）──
  {
    id: 'math-geometry-1',
    description: '数学几何大题：含 A点/B点/C点 但非选择题',
    subject: 'math',
    expectedQuestionType: 'calculation',
    expectedAnswerSource: 'handwriting',
    expectedIsSubjective: true,
    input: {
      mockVisionOutput: makeVO({
        subject: 'math',
        questionType: 'calculation',
        questionText: '在三角形 ABC 中，点A(0,0)、点B(4,0)、点C(0,3)。求三角形 ABC 的面积及 AB 边上的高。',
        studentAnswer: '面积=6，高=3',
        studentWork: '解：S=1/2×4×3=6，AB 边上的高为 C 点到 AB 的距离=3',
        answerSource: 'handwriting',
        studentAnswerConfidence: 0.88,
        questionTypeConfidence: 0.9,
        structureConfidence: 0.85,
        isSubjective: true,
        needsHumanReview: false,
      }),
    },
  },

  // ── Case 5：学生没有写答案（空答案 + unknown + 人工确认）──
  {
    id: 'math-blank-1',
    description: '数学题：学生未作答',
    subject: 'math',
    expectedQuestionType: 'calculation',
    expectedAnswerSource: 'unknown',
    expectedIsSubjective: true,
    input: {
      mockVisionOutput: makeVO({
        subject: 'math',
        questionType: 'calculation',
        questionText: '求函数 f(x)=sin x 的导数',
        studentAnswer: '',
        answerSource: 'unknown',
        studentAnswerConfidence: 0,
        questionTypeConfidence: 0.9,
        structureConfidence: 0.9,
        needsHumanReview: true,
      }),
    },
  },

  // ── Case 6：学生写"解：x=2"（手写答案）──
  {
    id: 'math-handwriting-1',
    description: '数学题：学生手写 解：x=2',
    subject: 'math',
    expectedQuestionType: 'calculation',
    expectedAnswerSource: 'handwriting',
    expectedIsSubjective: true,
    input: {
      mockVisionOutput: makeVO({
        subject: 'math',
        questionType: 'calculation',
        questionText: '解方程 x²-5x+6=0',
        studentAnswer: 'x=2',
        studentWork: '解：x²-5x+6=0，(x-2)(x-3)=0，x=2 或 x=3',
        answerSource: 'handwriting',
        studentAnswerConfidence: 0.93,
        questionTypeConfidence: 0.92,
        structureConfidence: 0.9,
        isSubjective: true,
        needsHumanReview: false,
      }),
    },
  },

  // ── 六科回归 ──
  {
    id: 'chinese-reading-1',
    description: '语文阅读理解',
    subject: 'chinese',
    expectedQuestionType: 'choice',
    expectedAnswerSource: 'printed_choice',
    expectedIsSubjective: false,
    input: {
      mockVisionOutput: makeVO({
        subject: 'chinese',
        questionType: 'choice',
        questionText: '下列对文章的理解，不正确的一项是？',
        options: [{ label: 'A', text: '选项1' }, { label: 'B', text: '选项2' }, { label: 'C', text: '选项3' }, { label: 'D', text: '选项4' }],
        studentAnswer: 'C',
        answerSource: 'printed_choice',
        studentAnswerConfidence: 0.9,
        questionTypeConfidence: 0.9,
        structureConfidence: 0.9,
        needsHumanReview: false,
      }),
    },
  },
  {
    id: 'foreign-reading-1',
    description: '外语语法选择',
    subject: 'foreign',
    expectedQuestionType: 'choice',
    expectedAnswerSource: 'printed_choice',
    expectedIsSubjective: false,
    input: {
      mockVisionOutput: makeVO({
        subject: 'foreign',
        questionType: 'choice',
        questionText: '次の文の（　）に入れるのに最も適当なものを選びなさい。',
        options: [{ label: 'A', text: 'は' }, { label: 'B', text: 'が' }, { label: 'C', text: 'を' }, { label: 'D', text: 'に' }],
        studentAnswer: 'B',
        answerSource: 'printed_choice',
        studentAnswerConfidence: 0.9,
        questionTypeConfidence: 0.9,
        structureConfidence: 0.9,
        needsHumanReview: false,
      }),
    },
  },
  {
    id: 'politics-material-1',
    description: '政治材料分析',
    subject: 'politics',
    expectedQuestionType: 'calculation',
    expectedAnswerSource: 'handwriting',
    expectedIsSubjective: true,
    input: {
      mockVisionOutput: makeVO({
        subject: 'politics',
        questionType: 'material_analysis',
        questionText: '结合材料，运用经济生活知识分析上述政策的影响',
        studentAnswer: '有利于市场资源配置',
        studentWork: '答：① 市场决定性作用 ② 政府宏观调控',
        answerSource: 'handwriting',
        studentAnswerConfidence: 0.85,
        questionTypeConfidence: 0.9,
        structureConfidence: 0.85,
        isSubjective: true,
        needsHumanReview: false,
      }),
    },
  },
  {
    id: 'history-material-1',
    description: '历史材料分析',
    subject: 'history',
    expectedQuestionType: 'calculation',
    expectedAnswerSource: 'handwriting',
    expectedIsSubjective: true,
    input: {
      mockVisionOutput: makeVO({
        subject: 'history',
        questionType: 'material_analysis',
        questionText: '根据材料并结合所学知识，分析工业革命对世界市场的影响',
        studentAnswer: '推动世界市场初步形成',
        studentWork: '答：工业革命扩大商品输出，殖民扩张加强联系',
        answerSource: 'handwriting',
        studentAnswerConfidence: 0.85,
        questionTypeConfidence: 0.9,
        structureConfidence: 0.85,
        isSubjective: true,
        needsHumanReview: false,
      }),
    },
  },
  {
    id: 'geography-map-1',
    description: '地理地图分析',
    subject: 'geography',
    expectedQuestionType: 'graph_analysis',
    expectedAnswerSource: 'handwriting',
    expectedIsSubjective: true,
    input: {
      mockVisionOutput: makeVO({
        subject: 'geography',
        questionType: 'map_analysis',
        questionText: '读图，分析该地区农业区位因素',
        studentAnswer: '光热充足，地形平坦',
        studentWork: '答：① 气候 ② 地形 ③ 水源 ④ 市场',
        answerSource: 'handwriting',
        studentAnswerConfidence: 0.85,
        questionTypeConfidence: 0.9,
        structureConfidence: 0.85,
        isSubjective: true,
        needsHumanReview: false,
      }),
    },
  },
];
