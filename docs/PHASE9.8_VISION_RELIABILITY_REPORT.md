# Phase9.8 Vision Reliability Report

> 阶段目标：建立 Golden Dataset 与 Vision Benchmark 评估能力，为后续可靠性验证提供可重复的指标基线。
> 范围：只新增测试数据/标注 schema/评估指标/测试/报告；不修改 Vision Prompt、Provider 调用、DeepSeek Prompt、数据库、API/UI，不优化识别效果，不新增业务功能。

---

## 1. 现有 Phase 9.7 Benchmark 检查

已检查 `server/src/vision/benchmark/`：

- `runBenchmarkCli.ts`：读取 `test-assets/vision/*.jpg|png`，调用 Qwen Vision，输出基础 Benchmark 报告。
- `visionBenchmark.ts`：单用例评估（questionType / 污染 / answerSource / isSubjective / needsHumanReview）。
- `benchmarkReport.ts`：批量汇总报告。
- `phase97RealPipelineBenchmark.ts`：Phase 9.7 新增的全链路压测脚本。
- 结论：现有 benchmark 缺少“人工 Golden 标注”和以下可靠性指标：
  - subject accuracy
  - questionType accuracy
  - questionText availability
  - answer extraction rate

本阶段新增 Golden Dataset 结构及对应评估能力，未改动现有 benchmark 逻辑。

---

## 2. Golden Dataset 结构

新增目录：

```text
test-assets/vision/golden/
├── README.md
├── schema.json
└── dataset.json
```

### 2.1 标注 schema

`test-assets/vision/golden/schema.json` 定义单条 Golden 用例：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | string | 用例唯一 ID |
| `imagePath` | string | 真实图片路径（相对项目根目录） |
| `subject` | string | 期望科目，如 `math` / `japanese` |
| `questionType` | string | 期望题型，如 `choice` / `proof` / `cloze` |
| `expectsQuestionText` | boolean | 该图是否应识别出题干文本 |
| `expectsAnswer` | boolean | 该图是否应提取到学生答案 |
| `notes` | string | 人工备注 |

### 2.2 当前 Golden 用例

| ID | 科目 | 题型 | 期望题干 | 期望答案 |
| --- | --- | --- | --- | --- |
| `japanese-cloze-a3d19e62` | japanese | cloze | ✅ | ❌ |
| `math-proof-a4dc49` | math | proof | ✅ | ✅ |
| `math-choice-choice-test` | math | choice | ✅ | ❌ |
| `japanese-cloze-japanese-question-01` | japanese | cloze | ✅ | ✅ |

---

## 3. 评估指标

新增评估能力位于：

```text
server/src/vision/benchmark/
├── goldenBenchmarkTypes.ts
├── goldenDataset.ts
├── goldenBenchmark.ts
└── runGoldenBenchmarkCli.ts
```

| 指标 | 定义 |
| --- | --- |
| subject accuracy | Vision 输出 `subject` 与 Golden `subject` 一致的比例 |
| questionType accuracy | Vision 输出 `questionType` 与 Golden `questionType` 一致的比例 |
| questionText availability | Vision 输出 `questionText` 非空的比例 |
| answer extraction rate | 在 `expectsAnswer=true` 的用例中，成功提取到 `studentAnswer` 或 `studentAnswers` 的比例 |

评估流程：

```text
Golden Dataset → 真实图片 → Vision Provider → normalize → Golden 评估 → 指标汇总
```

真实评估命令：

```bash
npx tsx server/src/vision/benchmark/runGoldenBenchmarkCli.ts
```

---

## 4. 真实评估结果

运行环境：

- 操作系统：Windows
- Node：v24.19.0
- Vision Provider：Qwen（`VISION_PROVIDER=qwen`）
- Golden 图片：4 张

| 指标 | 结果 |
| --- | --- |
| 总图片数 | 4 |
| subject accuracy | 75%（3/4） |
| questionType accuracy | 75%（3/4） |
| questionText availability | 75%（3/4） |
| answer extraction rate | 100%（2/2） |

### 逐条结果

| 用例 | 科目 | 题型 | 题干 | 答案提取 | 失败点 |
| --- | --- | --- | --- | --- | --- |
| `japanese-cloze-a3d19e62` | ✅ | ✅ | ✅ | N/A | 无 |
| `math-proof-a4dc49` | ✅ | ✅ | ✅ | ✅ | 无 |
| `math-choice-choice-test` | ❌ | ❌ | ❌ | N/A | 识别为 `japanese` / `other` / 空题干 |
| `japanese-cloze-japanese-question-01` | ✅ | ✅ | ✅ | ✅ | 无 |

---

## 5. 测试结果

新增测试文件：

```text
server/src/__tests__/golden-benchmark.test.ts
```

覆盖：

- Golden Dataset 加载与非法路径校验
- `hasExtractedAnswer` 单题/多题/空答案判断
- `evaluateGoldenCase` 正确与错误场景
- `summarizeGoldenReliability` 指标汇总
- `formatGoldenReliabilityReport` 输出内容

执行结果：

```bash
npx jest --runInBand
```

- **Test Suites: 59 passed, 59 total**
- **Tests: 881 passed, 881 total**（原 869 + 新增 12）
- Snapshots: 0 total

```bash
npx tsc -p server/tsconfig.json --noEmit   # 0 errors
npx tsc --noEmit                            # 0 errors
```

---

## 6. 新增/修改文件

| 文件 | 类型 |
| --- | --- |
| `test-assets/vision/golden/README.md` | 新增 Golden 说明 |
| `test-assets/vision/golden/schema.json` | 新增标注 schema |
| `test-assets/vision/golden/dataset.json` | 新增真实图片 Golden 标注 |
| `server/src/vision/benchmark/goldenBenchmarkTypes.ts` | 新增 Golden 评估类型 |
| `server/src/vision/benchmark/goldenDataset.ts` | 新增 Golden Dataset 加载器 |
| `server/src/vision/benchmark/goldenBenchmark.ts` | 新增评估与指标汇总 |
| `server/src/vision/benchmark/runGoldenBenchmarkCli.ts` | 新增 Golden 真实评估 CLI |
| `server/src/__tests__/golden-benchmark.test.ts` | 新增测试 |
| `docs/PHASE9.8_VISION_RELIABILITY_REPORT.md` | 本报告 |

---

## 7. 约束确认

- 未修改 Vision Prompt
- 未修改 Vision Provider 调用逻辑
- 未修改 DeepSeek Prompt
- 未修改数据库 migration
- 未修改 API/UI
- 未优化识别效果
- 未新增业务功能

---

## 8. 下一步建议（仅建议，不实施）

1. 扩充 Golden Dataset 至更多真实脱敏图片，覆盖数学填空、语文阅读/古诗文、英语、日语手写等缺失题型。
2. 将 Golden 评估接入持续回归流程，在 Prompt/Provider 变更前跑同一组 Golden 指标。
3. 增加“答案内容正确性”标注（不只提取率），例如期望答案文本匹配。
4. 对 `math-choice-choice-test` 的识别失败建立定向回归样本，待后续允许优化时使用。

---

*Phase 9.8 完成，停止进入 Vision 优化阶段。*
