/**
 * server/src/deepseek/analysisCache.ts —— DeepSeek 分析缓存（Phase 8.6）。
 *
 * 内存缓存：相同 questionText + studentAnswer + correctAnswer 复用分析结果。
 * TTL 24 小时。不缓存用户隐私（只缓存分析结果，不含图片/身份）。
 */

import { createHash } from 'crypto';

export interface AnalysisCacheEntry {
  key: string;
  result: unknown;   // AnalysisOutput（序列化安全）
  cachedAt: number;
  /** Phase 8.1：缓存版本（Prompt / 输出结构变更时递增，旧版本视为失效）。 */
  version: string;
}

const TTL_MS = 24 * 60 * 60 * 1000; // 24 小时
const MAX_ENTRIES = 200;

/**
 * Phase 8.1：缓存版本。Prompt 或 AnalysisOutput 结构变更时必须递增，
 * 避免旧版 Prompt 生成的结果污染新缓存。版本纳入 key 前缀并在读取时校验。
 */
export const ANALYSIS_CACHE_VERSION = 'v1';

const cache = new Map<string, AnalysisCacheEntry>();

/**
 * Phase 8.2/8.3：Prompt 内容 hash。
 * Phase 8.3 从 FNV-1a 升级为 SHA-256（crypto，64 位 hex）。
 * 兼容性：key 结构（version|promptHash|question|answer）不变；
 * 旧缓存（FNV hash 生成的 key）不会命中新 key，安全失效（重新分析），不会误用旧结果。
 */
export function hashPrompt(prompt: string): string {
  return createHash('sha256').update(prompt, 'utf8').digest('hex');
}

/**
 * 构建缓存 key：version + promptHash + question + answer。
 * promptHash 缺省时为空串（兼容旧调用，key 仍稳定）。
 */
export function buildAnalysisCacheKey(input: {
  questionText: string;
  studentAnswer: string;
  correctAnswer?: string | null;
  promptHash?: string;
}): string {
  return `${ANALYSIS_CACHE_VERSION}|${input.promptHash ?? ''}|${input.questionText}|${input.studentAnswer}|${input.correctAnswer ?? ''}`;
}

/**
 * Phase 8.1：条目是否有效（版本匹配且未过期）。
 * 独立纯函数便于单测覆盖版本失效逻辑。
 */
export function isAnalysisCacheEntryValid(entry: Pick<AnalysisCacheEntry, 'version' | 'cachedAt'>): boolean {
  return entry.version === ANALYSIS_CACHE_VERSION && Date.now() - entry.cachedAt <= TTL_MS;
}

/** 读取缓存（过期或版本不匹配返回 null 并清除）。 */
export function getCachedAnalysis(key: string): unknown | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (!isAnalysisCacheEntryValid(entry)) {
    cache.delete(key);
    return null;
  }
  return entry.result;
}

/** 写入缓存。 */
export function setCachedAnalysis(key: string, result: unknown): void {
  cache.set(key, { key, result, cachedAt: Date.now(), version: ANALYSIS_CACHE_VERSION });
  // 超限时移除最旧
  if (cache.size > MAX_ENTRIES) {
    const oldest = [...cache.values()].sort((a, b) => a.cachedAt - b.cachedAt)[0];
    if (oldest) cache.delete(oldest.key);
  }
}

/** 缓存是否命中（测试用）。 */
export function hasCachedAnalysis(key: string): boolean {
  const entry = cache.get(key);
  if (!entry) return false;
  if (!isAnalysisCacheEntryValid(entry)) {
    cache.delete(key);
    return false;
  }
  return true;
}

/** 清空缓存（测试用）。 */
export function clearAnalysisCache(): void {
  cache.clear();
}

/** 缓存大小（测试用）。 */
export function analysisCacheSize(): number {
  return cache.size;
}
