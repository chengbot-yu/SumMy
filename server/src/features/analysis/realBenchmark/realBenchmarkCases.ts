/**
 * server/src/features/analysis/realBenchmark/realBenchmarkCases.ts —— 真实 AI 分析 Benchmark 用例（Phase 8.2）。
 *
 * 六科覆盖 + 错误类型覆盖。只含题目与期望，无任何用户数据。
 * 与 Phase 8.1 规则 Benchmark 用例独立（benchmark 独立运行原则）。
 */

import type { RealBenchmarkCase } from './realBenchmarkTypes';

/** 六科 id → 中文名（供 DeepSeek Prompt 使用；映射表，非单科分支）。 */
export const SUBJECT_ID_TO_NAME: Record<string, string> = {
  math: '数学',
  chinese: '语文',
  foreign: '外语',
  politics: '政治',
  history: '历史',
  geography: '地理',
};

export const REAL_BENCHMARK_CASES: RealBenchmarkCase[] = [
  // ── 数学 ──
  { id: 'math-1', subject: 'math', questionText: '求 f(x)=x²-4x+3 的最小值', studentAnswer: 'x=1', correctAnswer: 'x=2', expectedErrorType: 'MISCONCEPTION', expectedKnowledgePoint: '二次函数最值' },
  { id: 'math-2', subject: 'math', questionText: '计算 3²+4²', studentAnswer: '25', correctAnswer: '25', expectedErrorType: 'CALCULATION_ERROR', expectedKnowledgePoint: '勾股定理' },
  { id: 'math-3', subject: 'math', questionText: '证明 x²≥0', studentAnswer: '画图说明', correctAnswer: '配方法 x²=(x)²≥0', expectedErrorType: 'METHOD_ERROR', expectedKnowledgePoint: '不等式' },
  { id: 'math-4', subject: 'math', questionText: '解方程 x+5=12', studentAnswer: 'x=6', correctAnswer: 'x=7', expectedErrorType: 'CARELESS_ERROR', expectedKnowledgePoint: '一元一次方程' },
  // ── 语文 ──
  { id: 'chinese-1', subject: 'chinese', questionText: '文中作者的态度是？', studentAnswer: 'A', correctAnswer: 'B', expectedErrorType: 'READING_ERROR', expectedKnowledgePoint: '阅读理解' },
  { id: 'chinese-2', subject: 'chinese', questionText: '「之」的用法', studentAnswer: '宾语前置', correctAnswer: '助词', expectedErrorType: 'MISCONCEPTION', expectedKnowledgePoint: '文言虚词' },
  // ── 外语 ──
  { id: 'foreign-1', subject: 'foreign', questionText: 'choose correct: has/have', studentAnswer: 'has', correctAnswer: 'have', expectedErrorType: 'KNOWLEDGE_GAP', expectedKnowledgePoint: '主谓一致' },
  // ── 历史 ──
  { id: 'history-1', subject: 'history', questionText: '工业革命时间', studentAnswer: '18世纪', correctAnswer: '18世纪中叶', expectedErrorType: 'CALCULATION_ERROR', expectedKnowledgePoint: '工业革命' },
  // ── 政治 ──
  { id: 'politics-1', subject: 'politics', questionText: '商品经济基本规律', studentAnswer: '供求关系', correctAnswer: '价值规律', expectedErrorType: 'MISCONCEPTION', expectedKnowledgePoint: '价值规律' },
  // ── 地理 ──
  { id: 'geography-1', subject: 'geography', questionText: '季风气候成因', studentAnswer: '太阳辐射', correctAnswer: '海陆热力性质差异', expectedErrorType: 'KNOWLEDGE_GAP', expectedKnowledgePoint: '气候成因' },
  // ── 粗心 / 未知 ──
  { id: 'careless-1', subject: 'math', questionText: '1+1=?', studentAnswer: '3', correctAnswer: '2', expectedErrorType: 'CARELESS_ERROR', expectedKnowledgePoint: '基本运算' },
  { id: 'unknown-1', subject: 'math', questionText: '综合题', studentAnswer: '答案', correctAnswer: null, expectedErrorType: 'UNKNOWN', expectedKnowledgePoint: '综合' },
];
