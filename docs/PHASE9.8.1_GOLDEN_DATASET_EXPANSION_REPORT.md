# Phase 9.8.1 Golden Dataset Expansion & Regression Validation Report

> 阶段：仅扩充测试覆盖与 Golden Dataset 结构支持，不进行任何 Vision 能力优化。
> 遵守禁止项：未修改 Vision Prompt / Provider 调用 / DeepSeek Prompt / normalize / quality / 数据库 / API / UI / 业务功能。

---

## 1. 修改文件列表

| 文件 | 类型 |
| --- | --- |
| `test-assets/vision/golden/README.md` | 完善文档，新增“新增图片规范” |
| `test-assets/vision/golden/schema.json` | 增加可选 `category` 字段 |
| `test-assets/vision/golden/dataset.json` | 为 4 个现有 case 增加 `category`，更新描述 |
| `test-assets/vision/golden/coverage-plan.json` | 新增 20 case 覆盖规划与缺失记录 |
| `server/src/vision/benchmark/goldenBenchmarkTypes.ts` | 新增 `GoldenReliabilitySubjectStat`，`GoldenReliabilityMetrics` 增加 `subjectStats` |
| `server/src/vision/benchmark/goldenBenchmark.ts` | 新增 `summarizeGoldenReliabilityBySubject`，汇总指标增加分科目统计 |
| `server/src/__tests__/golden-benchmark.test.ts` | 增加 dataset 加载/标注格式/缺失字段/多科目统计测试 |
| `docs/PHASE9.8.1_FAILURE_CASES.md` | 新增失败样本记录 |
| `docs/PHASE9.8.1_GOLDEN_DATASET_EXPANSION_REPORT.md` | 本报告 |

---

## 2. 新增测试数量

- 原 Golden Benchmark 测试：12 个
- 新增测试：**5 个**
  - dataset case id 唯一且可扩展字段正常
  - schema.json 包含必需标注字段
  - 缺失必填字段的 case 会被拒绝
  - metrics 包含 subjectStats 分科目统计
  - summarizeGoldenReliabilityBySubject 多科目统计
- 当前 `golden-benchmark.test.ts` 测试总数：**17 个**

---

## 3. Golden Dataset 当前规模

| 项目 | 数值 |
| --- | --- |
| 当前真实图片 Golden case | 4 |
| 目标设计容量 | 至少 20 |
| 覆盖科目 | math、japanese |
| 缺失科目 | chinese、english |
| 缺失题型 | math/fill_blank、japanese/choice、japanese/handwriting、chinese/reading、chinese/classical、english/reading、english/choice |

> 当前环境没有新增真实脱敏图片，因此未伪造图片；缺失项记录在 `coverage-plan.json`，结构已支持后续扩充到 20+ case。

---

## 4. 覆盖情况

### 当前已覆盖

| 科目 | 题型 | case id |
| --- | --- | --- |
| math | choice | `math-choice-choice-test` |
| math | proof / subjective | `math-proof-a4dc49` |
| japanese | reading / cloze | `japanese-cloze-a3d19e62` |
| japanese | answer list / cloze | `japanese-cloze-japanese-question-01` |

### 规划中但当前缺失

| 科目 | 题型 | 状态 |
| --- | --- | --- |
| math | fill_blank | missing |
| japanese | choice | missing |
| japanese | handwriting | missing |
| chinese | reading | missing |
| chinese | classical | missing |
| english | reading | missing |
| english | choice | missing |

---

## 5. 测试结果

执行：

```bash
npx jest --runInBand
```

结果：

- **Test Suites: 59 passed, 59 total**
- **Tests: 886 passed, 886 total**（原 881 + 新增 5）
- Snapshots: 0 total

类型检查：

```bash
npx tsc -p server/tsconfig.json --noEmit   # 0 errors
npx tsc --noEmit                            # 0 errors
```

---

## 6. 当前限制

1. **真实图片不足**
   - 当前仅 4 个 Golden case，未达到 20 case 目标。
   - 缺失数学填空、语文、英语、日语手写/选择题独立样本。

2. **未伪造图片**
   - 为避免假数据污染评估，当前只完成结构支持与缺失记录，不生成虚拟 case。

3. **标注深度有限**
   - 当前 schema 主要覆盖 subject / questionType / questionText / answer 提取。
   - 暂未包含“答案内容正确性”等更细粒度标注。

4. **真实评估结果未在本阶段重跑**
   - 本阶段侧重结构扩展与回归测试；Golden 真实指标沿用 Phase 9.8 运行结果。
   - 后续补充图片后可重跑 `runGoldenBenchmarkCli.ts` 更新指标。

---

## 7. 失败样本记录

已新增：

```text
docs/PHASE9.8.1_FAILURE_CASES.md
```

记录内容包括：

- `choice-test.jpg`：期望 math/choice/题干非空，实际 japanese/other/空题干。
- Phase 9.7 全链路中 quality 全量不通过、consensus 副模型不可用等风险。
- 当前数据缺口清单。

未提出任何修复方案。

---

*Phase 9.8.1 完成，停止，等待下一步指令。*
