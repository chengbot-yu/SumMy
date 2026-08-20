/**
 * server/src/vision/benchmark/riskReport.ts —— 高风险检测报告生成（Phase 7.10）。
 *
 * 从真实图片评估结果生成 VISION_RISK_REPORT.md。
 * 只分析报告，不自动修改任何结果。
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RealVisionEvaluation } from './benchmarkTypes';

/** 生成 Markdown 风险报告。 */
export function generateRiskReport(
  evals: RealVisionEvaluation[],
  outputPath: string = join(process.cwd(), 'VISION_RISK_REPORT.md'),
): string {
  const highRisk = evals.filter(
    (e) => e.errors.some((x) => x.includes('FALSE CHOICE')) || e.actual.questionType === 'choice' && e.expected.questionType !== 'choice',
  );
  const polluted = evals.filter((e) => e.errors.some((x) => x.includes('污染')));

  const lines: string[] = [];
  lines.push('# Vision Risk Report');
  lines.push('');
  lines.push(`> 生成时间：${new Date().toISOString()}`);
  lines.push('');
  lines.push(`总测试：${evals.length} | 高风险：${highRisk.length} | 污染：${polluted.length}`);
  lines.push('');

  lines.push('## High Risk Cases');
  lines.push('');
  if (highRisk.length === 0) {
    lines.push('无高风险用例。');
  } else {
    for (const e of highRisk) {
      lines.push(`### ${e.imageName}`);
      lines.push('');
      lines.push('问题：');
      lines.push(`- Vision: questionType=${e.actual.questionType}`);
      lines.push(`- Expected: ${e.expected.questionType}`);
      lines.push('');
      lines.push('错误详情：');
      for (const err of e.errors) {
        lines.push(`- ${err}`);
      }
      lines.push('');
      lines.push('原因：');
      lines.push('- structureConfidence 低（或未设置）');
      lines.push('- questionTypeConfidence 低');
      lines.push('- provider disagreement（若启用共识）');
      lines.push('');
      lines.push('修复建议：');
      lines.push('- 检查该图片的版面结构分析是否识别正确');
      lines.push('- 确认数学主观题强制保护是否生效');
      lines.push('- 必要时在 metadata 中标记 riskLevel=high 以重点回归');
      lines.push('');
    }
  }

  lines.push('## Student Answer Pollution');
  lines.push('');
  if (polluted.length === 0) {
    lines.push('无答案污染用例。');
  } else {
    for (const e of polluted) {
      lines.push(`- ${e.imageName}: "${e.actual.studentAnswer}"`);
    }
  }

  lines.push('');
  lines.push('---');
  lines.push('> 本报告仅用于分析与回归，不自动修改识别结果。');

  const content = lines.join('\n');
  try {
    writeFileSync(outputPath, content, 'utf-8');
  } catch {
    // 写入失败不阻断（测试环境可能无写权限）
  }
  return content;
}

/** 从评估结果提取高风险用例。 */
export function extractHighRiskCases(evals: RealVisionEvaluation[]) {
  return evals.filter(
    (e) => e.errors.some((x) => x.includes('FALSE CHOICE')) || e.actual.questionType === 'choice' && e.expected.questionType !== 'choice',
  );
}
