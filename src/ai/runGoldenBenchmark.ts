/**
 * src/ai/runGoldenBenchmark.ts
 * 仅用于开发测试的 Golden Benchmark Runner。
 * 不进入 App 运行流程。
 */

import { getCoverageSummary, validateGoldenCase, validateVisionRecognitionOutput, type GoldenBenchmarkCase } from './visionBenchmarkValidator';

export interface GoldenBenchmarkOptions {
  vision: (image: string, c: GoldenBenchmarkCase) => Promise<unknown>;
}

export interface GoldenBenchmarkFailure {
  id: string;
  reason: string;
}

export interface GoldenBenchmarkReport {
  totalCases: number;
  passed: number;
  failed: number;
  accuracy: number;
  failures: GoldenBenchmarkFailure[];
  coverage: ReturnType<typeof getCoverageSummary>;
}

export async function runGoldenBenchmark(dataset: unknown[], options: GoldenBenchmarkOptions): Promise<GoldenBenchmarkReport> {
  const failures: GoldenBenchmarkFailure[] = [];
  let passed = 0;

  for (let i = 0; i < dataset.length; i++) {
    const raw = dataset[i];
    const caseValidation = validateGoldenCase(raw);
    if (!caseValidation.valid) {
      failures.push({ id: `case-${i}`, reason: caseValidation.errors.join('; ') });
      continue;
    }
    const c = raw as GoldenBenchmarkCase;

    let output: unknown;
    try {
      output = await options.vision(c.image, c);
    } catch (err) {
      failures.push({ id: c.id, reason: `Vision 调用失败: ${err instanceof Error ? err.message : String(err)}` });
      continue;
    }

    const validation = validateVisionRecognitionOutput(output);
    if (!validation.valid) {
      failures.push({ id: c.id, reason: validation.errors.join('; ') });
      continue;
    }

    const normalized = validation.normalized as Record<string, unknown>;
    if (normalized.subject !== c.subject) {
      failures.push({ id: c.id, reason: `subject 不匹配: expected=${c.subject} actual=${String(normalized.subject)}` });
      continue;
    }

    passed++;
  }

  const totalCases = dataset.length;
  return {
    totalCases,
    passed,
    failed: totalCases - passed,
    accuracy: totalCases === 0 ? 0 : Math.round((passed / totalCases) * 1000) / 10,
    failures,
    coverage: getCoverageSummary(dataset),
  };
}
