/**
 * server/src/features/analysis/benchmark/analysisBenchmarkCases.ts —— AI 分析测试用例（Phase 8.1）。
 *
 * 六科覆盖 + 错误类型覆盖。
 * 每个用例附带模拟 DeepSeek 的分析信号（analysis / structuredKnowledgePoints / errorPatterns），
 * 用于评估三层错误分类的真实准确率。不改动任何实际错题数据。
 */

import type { AnalysisBenchmarkCase } from './analysisBenchmarkTypes';

export const ANALYSIS_BENCHMARK_CASES: AnalysisBenchmarkCase[] = [
  // ── 数学 ──
  {
    id: 'math-1', description: '数学：概念混淆', subject: 'math',
    questionText: '求 f(x)=x²-4x+3 的最小值', studentAnswer: 'x=1', correctAnswer: 'x=2',
    expectedErrorType: 'MISCONCEPTION', expectedKnowledgePoint: '二次函数最值',
    analysis: '学生混淆了顶点坐标与对称轴的关系，对二次函数最值的概念理解错误。',
    structuredKnowledgePoints: [{ name: '二次函数最值', category: 'concept', confidence: 0.85 }],
    errorPatterns: ['混淆函数单调性与最值的关系'],
  },
  {
    id: 'math-2', description: '数学：计算错误', subject: 'math',
    questionText: '计算 3²+4²', studentAnswer: '25', correctAnswer: '25',
    expectedErrorType: 'CALCULATION_ERROR', expectedKnowledgePoint: '勾股定理',
    analysis: '学生在计算平方和时运算正确，但过程中出现运算错误。',
    structuredKnowledgePoints: [{ name: '平方计算', category: 'calculation', confidence: 0.9 }],
    errorPatterns: ['计算过程粗疏'],
  },
  {
    id: 'math-3', description: '数学：方法错误', subject: 'math',
    questionText: '证明 x²≥0', studentAnswer: '画图说明', correctAnswer: '配方法 x²=(x)²≥0',
    expectedErrorType: 'METHOD_ERROR', expectedKnowledgePoint: '不等式',
    analysis: '学生解题方法选择不当，思路方向有误，应使用配方法证明。',
    structuredKnowledgePoints: [{ name: '不等式证明', category: 'method', confidence: 0.8 }],
    errorPatterns: ['解题思路偏离'],
  },
  {
    id: 'math-4', description: '数学：粗心错误', subject: 'math',
    questionText: '解方程 x+5=12', studentAnswer: 'x=6', correctAnswer: 'x=7',
    expectedErrorType: 'CARELESS_ERROR', expectedKnowledgePoint: '一元一次方程',
    analysis: '学生粗心，移项时笔误。',
    errorPatterns: ['移项笔误'],
  },
  // ── 语文 ──
  {
    id: 'chinese-1', description: '语文：阅读理解', subject: 'chinese',
    questionText: '文中作者的态度是？', studentAnswer: 'A', correctAnswer: 'B',
    expectedErrorType: 'READING_ERROR', expectedKnowledgePoint: '阅读理解',
    analysis: '学生阅读时审题不清，忽略了题干关键词。',
    structuredKnowledgePoints: [{ name: '阅读理解', category: 'reading', confidence: 0.8 }],
    errorPatterns: ['阅读中忽略指代关系'],
  },
  {
    id: 'chinese-2', description: '语文：文言文', subject: 'chinese',
    questionText: '「之」的用法', studentAnswer: '宾语前置', correctAnswer: '助词',
    expectedErrorType: 'MISCONCEPTION', expectedKnowledgePoint: '文言实词',
    analysis: '学生对「之」字的用法理解错误，混淆了助词与宾语前置。',
    structuredKnowledgePoints: [{ name: '文言虚词', category: 'concept', confidence: 0.85 }],
    errorPatterns: ['虚词用法混淆'],
  },
  // ── 外语 ──
  {
    id: 'foreign-1', description: '外语：语法', subject: 'foreign',
    questionText: 'choose correct: has/have', studentAnswer: 'has', correctAnswer: 'have',
    expectedErrorType: 'KNOWLEDGE_GAP', expectedKnowledgePoint: '主谓一致',
    analysis: '学生对主谓一致规则未掌握。',
    structuredKnowledgePoints: [{ name: '主谓一致', category: 'memory', confidence: 0.8 }],
    errorPatterns: ['语法规则记忆缺失'],
  },
  // ── 历史 ──
  {
    id: 'history-1', description: '历史：时间线', subject: 'history',
    questionText: '工业革命时间', studentAnswer: '18世纪', correctAnswer: '18世纪中叶',
    expectedErrorType: 'CALCULATION_ERROR', expectedKnowledgePoint: '工业革命',
    analysis: '学生将世纪计算错误，工业革命开始于18世纪中叶。',
    structuredKnowledgePoints: [{ name: '工业革命时间', category: 'calculation', confidence: 0.85 }],
    errorPatterns: ['时间换算错误'],
  },
  // ── 政治 ──
  {
    id: 'politics-1', description: '政治：概念', subject: 'politics',
    questionText: '商品经济基本规律', studentAnswer: '供求关系', correctAnswer: '价值规律',
    expectedErrorType: 'MISCONCEPTION', expectedKnowledgePoint: '价值规律',
    analysis: '学生混淆了商品经济的基本规律，对价值规律概念理解错误。',
    structuredKnowledgePoints: [{ name: '价值规律', category: 'concept', confidence: 0.85 }],
    errorPatterns: ['概念混淆'],
  },
  // ── 地理 ──
  {
    id: 'geography-1', description: '地理：区域分析', subject: 'geography',
    questionText: '季风气候成因', studentAnswer: '太阳辐射', correctAnswer: '海陆热力性质差异',
    expectedErrorType: 'KNOWLEDGE_GAP', expectedKnowledgePoint: '气候成因',
    analysis: '学生对季风气候成因知识未掌握，属于知识盲区。',
    structuredKnowledgePoints: [{ name: '季风气候成因', category: 'memory', confidence: 0.8 }],
    errorPatterns: ['成因知识缺失'],
  },
  // ── 粗心 ──
  {
    id: 'careless-1', description: '六科：粗心错误', subject: 'math',
    questionText: '1+1=?', studentAnswer: '3', correctAnswer: '2',
    expectedErrorType: 'CARELESS_ERROR', expectedKnowledgePoint: '基本运算',
    analysis: '学生粗心，将 1+1 算成 3。',
    errorPatterns: ['粗心笔误'],
  },
  // ── 未知 ──
  {
    id: 'unknown-1', description: '六科：无法分类', subject: 'math',
    questionText: '综合题', studentAnswer: '答案', correctAnswer: null,
    expectedErrorType: 'UNKNOWN', expectedKnowledgePoint: '综合',
    analysis: '题目信息不完整，无法判断错误类型。',
    errorPatterns: [],
  },
];
