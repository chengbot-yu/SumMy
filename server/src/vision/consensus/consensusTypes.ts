/**
 * server/src/vision/consensus/consensusTypes.ts —— Vision Consensus 类型（Phase 7.9）。
 *
 * 双 Provider 仲裁：主模型低置信时调用副模型比较，自动纠错。
 */

import type { VisionOutput } from '../types';

/** 单个 Provider 的识别结果。 */
export interface ProviderResult {
  provider: string;
  result: VisionOutput;
  confidence: number;
}

/** Consensus 最终结果。 */
export interface VisionConsensusResult {
  finalResult: VisionOutput;
  providers: ProviderResult[];
  agreementScore: number;
  needsHumanReview: boolean;
  reason: string[];
}

/** 自动纠错记录。 */
export interface AutoCorrectionRecord {
  corrected: boolean;
  reasons: string[];
}
