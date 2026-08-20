# Vision Benchmark Result

> 自动生成报告，用于 Golden Dataset 可靠性回归。

## 基本信息

- 测试时间：2026-08-20T11:10:51.198Z
- Dataset 数量：13
- 命令：`npx tsx server/src/vision/benchmark/runGoldenBenchmarkCli.ts`

## 总体指标

| 指标 | 结果 |
| --- | --- |
| subject accuracy | 77% |
| questionType accuracy | 23% |
| questionText availability | 92% |
| answer extraction rate | 100% (11 个期望答案用例) |

## 分科目统计

| 科目 | 总数 | subject | questionType | questionText | answer |
| --- | --- | --- | --- | --- | --- |
| japanese | 6 | 67% | 33% | 100% | 100% (5) |
| math | 7 | 86% | 14% | 86% | 100% (6) |

## 失败案例列表

| caseId | 错误 |
| --- | --- |
| math-choice-choice-test | subject=japanese（期望 math）; questionType=reading（期望 choice）; questionText 为空 |
| japanese-cloze-japanese-question-01 | subject=未设置（期望 japanese）; questionType=choice（期望 cloze） |
| japanese-001 | questionType=choice（期望 reading） |
| japanese-003 | questionType=choice（期望 reading） |
| japanese-004 | subject=未设置（期望 japanese）; questionType=choice（期望 reading） |
| math-fill-002 | questionType=calculation（期望 fill_blank） |
| math-fill-003 | questionType=calculation（期望 fill_blank） |
| math-fill-004 | questionType=math_subjective（期望 fill_blank） |
| math-fill-005 | questionType=calculation（期望 fill_blank） |
| math-fill-006 | questionType=proof（期望 fill_blank） |

---
> 本报告由 Golden Benchmark 自动生成，仅供回归验证使用。