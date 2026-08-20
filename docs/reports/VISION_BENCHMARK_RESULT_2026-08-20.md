# Vision Benchmark Result

> 自动生成报告，用于 Golden Dataset 可靠性回归。

## 基本信息

- 测试时间：2026-08-20T10:05:11.845Z
- Dataset 数量：4
- 命令：`npx tsx server/src/vision/benchmark/runGoldenBenchmarkCli.ts`

## 总体指标

| 指标 | 结果 |
| --- | --- |
| subject accuracy | 50% |
| questionType accuracy | 25% |
| questionText availability | 75% |
| answer extraction rate | 100% (2 个期望答案用例) |

## 分科目统计

| 科目 | 总数 | subject | questionType | questionText | answer |
| --- | --- | --- | --- | --- | --- |
| japanese | 2 | 50% | 50% | 100% | 100% (1) |
| math | 2 | 50% | 0% | 50% | 100% (1) |

## 失败案例列表

| caseId | 错误 |
| --- | --- |
| math-proof-a4dc49 | questionType=math_subjective（期望 proof） |
| math-choice-choice-test | subject=japanese（期望 math）; questionType=reading（期望 choice）; questionText 为空 |
| japanese-cloze-japanese-question-01 | subject=未设置（期望 japanese）; questionType=choice（期望 cloze） |

---
> 本报告由 Golden Benchmark 自动生成，仅供回归验证使用。