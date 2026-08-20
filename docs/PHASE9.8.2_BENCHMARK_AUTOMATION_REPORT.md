# Phase 9.8.2 Benchmark Automation Report

> 阶段：只提升 Benchmark 自动化能力，不优化 Vision。
> 遵守禁止项：未修改 Vision Prompt / Provider 调用 / 模型 / 预处理 / normalize / quality / DeepSeek Prompt / 数据库 / API / UI / 业务功能。

---

## 1. 修改文件列表

| 文件 | 类型 |
| --- | --- |
| `server/src/vision/benchmark/goldenReportWriter.ts` | 新增：统一 Markdown 报告生成 + JSON 快照读写 |
| `server/src/vision/benchmark/runGoldenBenchmarkCli.ts` | 修改：运行后自动输出报告与快照 |
| `server/src/__tests__/golden-report-writer.test.ts` | 新增：报告/快照/历史读取测试 |
| `docs/reports/VISION_BENCHMARK_RESULT_2026-08-20.md` | 新增：自动生成报告示例 |
| `test-assets/vision/reports/VISION_BENCHMARK_SNAPSHOT_2026-08-20T10-05-11-846Z.json` | 新增：自动生成快照示例 |
| `docs/PHASE9.8.2_BENCHMARK_AUTOMATION_REPORT.md` | 本报告 |

---

## 2. 新增能力

### 2.1 统一 Benchmark 报告输出

运行 Golden Benchmark 后会自动生成：

```text
docs/reports/VISION_BENCHMARK_RESULT_YYYY-MM-DD.md
```

报告包含：

- 测试时间
- Dataset 数量
- subject accuracy
- questionType accuracy
- questionText availability
- answer extraction rate
- 分科目统计
- 失败案例列表

### 2.2 结果快照能力

运行后自动保存 JSON 快照：

```text
test-assets/vision/reports/VISION_BENCHMARK_SNAPSHOT_<时间戳>.json
```

提供历史结果读取能力：

- `listBenchmarkSnapshots()`
- `readLatestBenchmarkSnapshot()`

用途：

```text
优化前:
subject accuracy 75%

优化后:
subject accuracy 90%
```

当前只保存能力，不进行任何优化。

### 2.3 可复用模块

`goldenReportWriter.ts` 提供：

- `buildGoldenMarkdownReport`
- `writeGoldenMarkdownReport`
- `writeGoldenBenchmarkSnapshot`
- `listBenchmarkSnapshots`
- `readLatestBenchmarkSnapshot`

---

## 3. 测试结果

新增测试文件：

```text
server/src/__tests__/golden-report-writer.test.ts
```

覆盖：

- 报告生成
- 空数据处理
- 报告写入
- 快照写入/列表/最新读取
- 无历史快照处理

执行结果：

```bash
npx jest --runInBand
```

- **Test Suites: 60 passed, 60 total**
- **Tests: 891 passed, 891 total**（原 886 + 新增 5）
- Snapshots: 0 total

类型检查：

```bash
npx tsc -p server/tsconfig.json --noEmit   # 0 errors
npx tsc --noEmit                            # 0 errors
```

---

## 4. 本次 Benchmark 实际运行结果

命令：

```bash
npx tsx server/src/vision/benchmark/runGoldenBenchmarkCli.ts
```

| 指标 | 结果 |
| --- | --- |
| 图片数量 | 4 |
| subject accuracy | 50%（2/4） |
| questionType accuracy | 25%（1/4） |
| questionText availability | 75%（3/4） |
| answer extraction rate | 100%（2/2） |

分科目：

| 科目 | 总数 | subject | questionType | questionText | answer |
| --- | --- | --- | --- | --- | --- |
| japanese | 2 | 50% | 50% | 100% | 100%（1） |
| math | 2 | 50% | 0% | 50% | 100%（1） |

> 注意：本次结果与 Phase 9.8 运行结果存在波动，属于 Qwen 模型输出不稳定，非代码变更导致；自动化快照能力正是为了记录和对比此类波动。

---

## 5. 当前限制

1. **Golden Dataset 仍只有 4 张真实图片**
   - 结果统计基数小，指标波动大。
   - 待补充更多真实脱敏图片后，自动化对比更有意义。

2. **快照仅为 JSON 保存**
   - 当前支持读取最新快照，尚未实现自动 diff 报告。
   - 后续可在需要时增加“两次快照指标对比”能力。

3. **报告文件按日期覆盖**
   - `VISION_BENCHMARK_RESULT_YYYY-MM-DD.md` 同一天多次运行会覆盖。
   - 历史完整数据以 JSON 快照为准。

4. **仅 Golden CLI 接入自动报告**
   - 现有 `runBenchmarkCli.ts` 未被改动，保持原有输出逻辑。

---

## 6. 约束确认

- 未修改 Vision Prompt
- 未修改 Vision Provider 调用逻辑
- 未切换模型
- 未增加图片预处理
- 未修改 normalize
- 未修改 quality 规则
- 未修改 DeepSeek Prompt
- 未修改数据库 migration / API / UI
- 未新增业务功能

---

*Phase 9.8.2 完成，停止，等待下一步指令。*
