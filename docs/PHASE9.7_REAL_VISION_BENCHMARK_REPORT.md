# Phase9.7 Real Vision Benchmark Report

> 阶段：真实 Vision Benchmark 与可靠性验证
> 范围：只测试、只记录、不修复；不新增业务功能、不修改 UI/Prompt/数据库/架构。

---

## 1. 测试环境

| 项目 | 说明 |
| --- | --- |
| 操作系统 | Windows |
| Node 版本 | v24.19.0 |
| 工作目录 | `E:\dsh\proj` |
| Shell | PowerShell（pwsh） |
| Vision Provider | Qwen（`VISION_PROVIDER=qwen`） |
| DeepSeek 模型 | `deepseek-chat`（实际返回 `deepseek-v4-flash`） |
| 现有 Vision Benchmark | `npx tsx server/src/vision/benchmark/runBenchmarkCli.ts` |
| Phase 9.7 全链路压测脚本 | `npx tsx server/src/vision/benchmark/phase97RealPipelineBenchmark.ts` |
| 测试数据目录 | `test-assets/vision/`、`server/test-images/` |

---

## 2. 测试数据

### 2.1 真实图片统计

当前真实图片去重后共 **4 张**。

| 科目 | 数量 | 题型 |
| --- | --- | --- |
| 数学 | 2 | 选择题（`choice-test.jpg`）、解答题/证明题（`a4dc49...jpg`） |
| 日语 | 2 | 阅读/完形（`a3d19e62...jpg`）、选择题/答案列表（`japanese-question-01.jpg`） |
| 语文 | 0 | 无真实图片（仅有 `chinese-reading-01.txt`、`chinese-classical-01.txt` 文本用例） |
| 英语 | 0 | 无真实图片 |

### 2.2 覆盖情况

| 要求 | 状态 |
| --- | --- |
| 数学：选择题 | ✅ 有真实图片 |
| 数学：填空题 | ❌ 无真实图片 |
| 数学：解答题 | ✅ 有真实图片（证明题/大题步骤） |
| 日语：阅读 | ✅ 有真实图片（完形/阅读） |
| 日语：选择题 | ✅ 有真实图片 |
| 日语：手写答案 | ⚠️ 无独立真实图片；`japanese-question-01.jpg` 覆盖答案列表 |
| 语文：阅读 | ❌ 无真实图片 |
| 语文：古诗文 | ❌ 无真实图片 |

> 已补充 `test-assets/vision/choice-test.jpg`、`test-assets/vision/japanese-question-01.jpg` 两张已有真实脱敏测试图片；未伪造图片。

---

## 3. 测试结果

### 3.1 指标汇总

| 指标 | 结果 |
| --- | --- |
| 图片数量 | 4 |
| 成功识别（Vision 调用成功） | 4/4 = 100% |
| 失败数量（硬失败） | 0/4 = 0% |
| normalize 成功率 | 4/4 = 100% |
| quality 失败率（不通过） | 4/4 = 100% |
| consensus 修正率 | 0/4 = 0% |
| DeepSeek 成功率 | 4/4 = 100% |
| 最终入库成功 | 未在服务端真实图片压测中直接执行（SQLite 保存位于客户端层，由现有 Jest repository 测试覆盖） |

### 3.2 逐图结果

| 图片 | 科目 | Vision 调用 | 题干识别 | normalize | quality | consensus 修正 | DeepSeek |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `a3d19e62...jpg` | 日语 | ✅ | ✅ 非空 | ✅ | ❌ poor | ❌ 未修正 | ✅ |
| `a4dc49...jpg` | 数学 | ✅ | ✅ 非空 | ✅ | ❌ poor | ❌ 未修正 | ✅ |
| `choice-test.jpg` | 数学 | ✅ | ❌ 空 | ✅ | ❌ poor | ❌ 未修正 | ✅ |
| `japanese-question-01.jpg` | 日语 | ✅ | ✅ 非空 | ✅ | ❌ poor | ❌ 未修正 | ✅ |

> 说明：`choice-test.jpg` 实际被 Vision 识别为 `japanese`、`questionType=other`，属于识别质量风险；DeepSeek 虽返回成功，但输入质量低，结果可用性需谨慎看待。

---

## 4. 失败案例

| 图片编号 | 科目 | 问题阶段 | 错误分类 |
| --- | --- | --- | --- |
| `choice-test.jpg` | 数学 | Vision 识别 | A（Vision 模型识别问题）；F（测试图片本身识别难度高） |
| `japanese-question-01.jpg` | 日语 | Vision 识别 | A（题型/confidence/answerSource 不稳定） |
| 全部 4 张 | 数学/日语 | quality | C（quality 规则对无作答/证明题/低置信场景过严） |
| 全部 4 张 | 数学/日语 | consensus | D（副模型不可用，未产生实际修正） |
| 数据集整体 | 数学/日语/语文/英语 | 测试数据 | F（真实图片不足，缺数学填空、语文、英语等） |

未发现：
- B normalize 解析问题：0 例
- E DeepSeek 分析问题：0 例

---

## 5. 风险排序

### 高
1. **真实图片样本不足**
   - 仅 4 张，缺失数学填空、语文阅读/古诗文、英语、独立日语手写样本；结论不能代表全科真实环境。
2. **quality 全量不通过**
   - 4 张真实图片全部 `poor`，会导致大量人工确认，影响实际使用体验。

### 中
3. **`choice-test.jpg` 识别失败**
   - 空题干、科目/题型误判属于 Vision 模型能力限制；DeepSeek 在空输入上成功不代表结果正确。
4. **consensus 修正能力未验证**
   - 副模型不可用，双 Provider 共识的实际修正率无法评估。
5. **`japanese-question-01.jpg` 元数据不稳定**
   - `confidence` / `answerSource` 缺失，依赖兜底逻辑。

### 低
6. **DeepSeek 管道稳定性**
   - 当前 4/4 成功，但基于低质量输入；正确性需后续结合标注评估。

---

## 6. 下一阶段建议

1. **【高】扩充真实脱敏图片集**
   - 用户提供 ≥20 张真实错题照片：数学（选择/填空/解答）、日语（阅读/选择/手写）、语文（阅读/古诗文）、英语。
   - 禁止程序化伪造图片；补充后重跑本流程。

2. **【高】评估 quality 规则**
   - 针对“无作答”“证明题/主观题”“低置信但 studentWork 完整”场景，确认是否过严；本轮只记录，不修改。

3. **【中】配置 Gemini 副模型后复测 consensus**
   - 验证双 Provider 低置信仲裁、自动纠错与修正率。

4. **【中】建立失败样本回归集**
   - 将 `choice-test.jpg`、`japanese-question-01.jpg` 等加入定向回归集，后续优化后复测。

5. **【低】扩展 DeepSeek 正确性评估**
   - 当前只统计“是否成功返回”；后续可引入期望知识点/错因标注，统计语义准确率。

---

## 7. 测试确认与 Git 状态

### 测试结果

```bash
npx jest --runInBand
```

- **Test Suites: 58 passed, 58 total**
- **Tests: 869 passed, 869 total**
- Snapshots: 0 total

```bash
npx tsc -p server/tsconfig.json --noEmit   # 0 errors
npx tsc --noEmit                            # 0 errors
```

### Git 状态检查

```text
 M VISION_RISK_REPORT.md
 M server/src/__tests__/analysis-validation.test.ts
 M server/src/__tests__/normalize.test.ts
 M server/src/deepseek/analysis.ts
 M server/src/routes/analyze.ts
 M server/src/routes/review.ts
 M server/src/vision/normalize.ts
?? docs/PHASE9.6_DATA_FIX_REPORT.md
?? docs/PHASE9.7_REAL_VISION_BENCHMARK_REPORT.md
?? server/src/vision/benchmark/phase97RealPipelineBenchmark.ts
?? test-assets/vision/PHASE9.7_DATASET.md
?? test-assets/vision/choice-test.jpg
?? test-assets/vision/japanese-question-01.jpg
```

说明：
- `M` 文件主要来自 Phase 9.6 已实施的数据处理修复；
- `??` 为本阶段新增测试数据、压测脚本与报告；
- 未修改业务逻辑、Prompt、数据库 migration、UI、training/planner。
