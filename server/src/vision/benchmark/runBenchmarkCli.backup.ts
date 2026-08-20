/**
 * server/src/vision/benchmark/runBenchmarkCli.ts —— 真实图片 Benchmark CLI（Phase 7.8）。
 *
 * 用法：npx tsx server/src/vision/benchmark/runBenchmarkCli.ts
 * 读取 test-assets/vision/*.jpg|png → 调用 Vision Provider → 生成报告。
 * 不写数据库，不传图片到服务器存储。
 */

import dotenv from 'dotenv';

dotenv.config({ path: './server/.env' });
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createVisionProvider } from '../VisionProviderFactory';
import { evaluateVisionResult } from './visionBenchmark';
import { generateBenchmarkReport, formatBenchmarkReport } from './benchmarkReport';
import type { BenchmarkRunResult, VisionBenchmarkCase } from './benchmarkTypes';
import { detectMathSubjectiveStructure } from '../mathRecognition';

const ASSETS_DIR = join(process.cwd(), 'test-assets', 'vision');

async function main() {
  // 读取本地测试图片
  let files: string[] = [];
  try {
    files = readdirSync(ASSETS_DIR).filter((f) => /\.(jpg|jpeg|png)$/i.test(f));
  } catch {
    console.warn(`[benchmark] 未找到目录 ${ASSETS_DIR}，跳过真实图片测试`);
  }

  if (files.length === 0) {
    console.log('无真实图片样本（可在 test-assets/vision/ 放置 jpg/png 图片后重跑）');
  } else {
    const provider = createVisionProvider();
    const results: BenchmarkRunResult[] = [];

    for (const file of files) {
      const imagePath = join(ASSETS_DIR, file);
      const base64 = readFileSync(imagePath).toString('base64');
      console.log(`[benchmark] 识别 ${file}...`);
      const visionResult = await provider.recognize({
        imageBase64: base64,
        mimeType: 'image/jpeg',
        subjectName: '数学',
      });
      const output = visionResult.output;

      // 数学主观题检测补充
      const math = detectMathSubjectiveStructure({
        subject: output.subject,
        questionText: output.questionText,
        visualElements: output.visualElements,
      });
      if (math.isLikelySubjective && output.questionType === 'choice') {
        output.needsHumanReview = true;
      }

      // 用模拟 case 做基本评估（questionType 期望来自文件前缀 math-calc / math-proof / math-choice）
      const expectedType =
        file.includes('calc') ? 'calculation'
        : file.includes('proof') ? 'proof'
        : file.includes('choice') ? 'choice'
        : 'calculation';
      const benchCase: VisionBenchmarkCase = {
        id: file,
        description: `真实图片 ${file}`,
        subject: output.subject ?? 'math',
        expectedQuestionType: expectedType,
        expectedAnswerSource: output.answerSource ?? 'unknown',
        expectedIsSubjective: expectedType !== 'choice',
        input: { image: imagePath },
      };
      const evaluation = evaluateVisionResult(benchCase, output);
      results.push({
        caseId: file,
        description: `真实图片 ${file}`,
        subject: output.subject ?? 'math',
        evaluation,
        actualQuestionType: output.questionType,
        actualAnswerSource: output.answerSource,
        actualIsSubjective: output.isSubjective,
        actualNeedsHumanReview: output.needsHumanReview,
        highRisk: false,
      });
    }

    const report = generateBenchmarkReport(results);
    console.log(formatBenchmarkReport(report));
  }
}

// 兜底：确保脚本可独立运行
if (require.main === module) {
  main().catch((e) => {
    console.error('[benchmark] 失败:', e);
    process.exit(1);
  });
}
