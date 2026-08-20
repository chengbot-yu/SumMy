# Phase 9.8.3 Dataset Collection Support Report

> 阶段：只提升 Golden Dataset 数据收集与管理能力，不进行 Vision 优化。
> 遵守禁止项：未修改 Vision Prompt / Provider 调用 / 模型 / 预处理 / normalize / quality / DeepSeek Prompt / 数据库 / API / UI / 业务功能。

---

## 1. 修改文件列表

| 文件 | 类型 |
| --- | --- |
| `server/src/vision/benchmark/goldenDatasetValidator.ts` | 新增：Dataset 完整性校验 |
| `server/src/vision/benchmark/goldenBenchmarkTypes.ts` | 修改：`GoldenVisionCase` 增加可选 `questionCount` |
| `server/src/vision/benchmark/runGoldenBenchmarkCli.ts` | 修改：运行前执行 Dataset 校验，错误时中止并明确提示 |
| `test-assets/vision/golden/schema.json` | 修改：增加 `questionCount` 字段定义 |
| `test-assets/vision/golden/dataset.json` | 修改：4 个 case 增加 `questionCount` |
| `test-assets/vision/golden/TEMPLATE.json` | 新增：数据录入模板 |
| `test-assets/vision/golden/README.md` | 修改：补充数据校验说明与录入规范 |
| `server/src/__tests__/golden-dataset-validator.test.ts` | 新增：校验测试 |
| `docs/PHASE9.8.3_DATASET_COLLECTION_SUPPORT_REPORT.md` | 本报告 |

---

## 2. 新增能力

### 2.1 Dataset Validation

新增 `goldenDatasetValidator.ts`，支持：

- dataset 文件是否存在
- JSON 是否可解析
- 图片文件是否存在
- 必填字段是否完整
- `subject` 是否合法
- `questionType` 是否合法
- `questionCount` 是否为正整数
- case id 是否重复
- 空 dataset 给出 warning

校验原则：

- 只报告错误，不自动修复数据。
- 错误信息包含具体 case 位置，如 `cases[0].subject 非法`。

### 2.2 数据收集模板

新增：

```text
test-assets/vision/golden/TEMPLATE.json
```

包含：

- 标注字段说明
- 示例格式
- 新增真实图片注意事项

### 2.3 CLI 接入校验

`runGoldenBenchmarkCli.ts` 在运行前自动校验 Golden Dataset：

- 校验失败：输出全部错误并退出，不执行 Vision 调用。
- 校验通过：正常执行 Benchmark 并生成报告/快照。

### 2.4 当前 Dataset 校验结果

```text
valid: true
errors: []
warnings: []
caseCount: 4
```

---

## 3. 测试结果

新增测试文件：

```text
server/src/__tests__/golden-dataset-validator.test.ts
```

覆盖：

- 正常 dataset
- 缺少图片
- 缺少 JSON 文件 / JSON 解析失败
- subject 字段错误
- questionType 字段错误
- questionCount 字段错误
- 缺失必填字段
- 空 dataset
- 重复 id

执行结果：

```bash
npx jest --runInBand
```

- **Test Suites: 61 passed, 61 total**
- **Tests: 901 passed, 901 total**（原 891 + 新增 10）
- Snapshots: 0 total

类型检查：

```bash
npx tsc -p server/tsconfig.json --noEmit   # 0 errors
npx tsc --noEmit                            # 0 errors
```

---

## 4. 当前限制

1. **真实图片仍只有 4 张**
   - Dataset 管理能力已完善，但实际样本量未增加。
   - 指标波动问题仍需更多真实脱敏图片解决。

2. **校验为静态完整性检查**
   - 能发现“图片不存在/字段非法”，但无法自动判断标注内容是否语义正确。
   - 期望答案/题型等仍依赖人工确认。

3. **subject 白名单为规划集合**
   - 当前允许常见高考科目；若未来新增科目，需要同步扩展 `ALLOWED_SUBJECTS`。

4. **questionType 白名单覆盖现有 Vision 类型**
   - 若 Vision 类型体系扩展，需要同步更新 `ALLOWED_QUESTION_TYPES`。

---

## 5. 约束确认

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

*Phase 9.8.3 完成，停止，等待下一步指令。*
