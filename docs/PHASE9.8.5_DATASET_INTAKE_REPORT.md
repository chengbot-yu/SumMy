# Phase 9.8.5 Dataset Intake Report

> 阶段：建立真实图片进入 Golden Dataset 的标准 Intake 流程，不进行 Vision 优化。
> 遵守禁止项：未修改 Vision Prompt / Provider / 模型 / 预处理 / normalize / quality / DeepSeek Prompt / 数据库 / API / UI / 业务功能，未生成伪造测试图片，未自动修改人工标注。

---

## 1. 修改文件列表

| 文件 | 类型 |
| --- | --- |
| `server/src/vision/benchmark/goldenIntake.ts` | 新增：Intake 扫描、校验、coverage 变化计算 |
| `server/src/vision/benchmark/runGoldenIntakeCheckCli.ts` | 新增：Intake Check CLI |
| `server/src/vision/benchmark/goldenCoverage.ts` | 修改：coverage 计算会结合 dataset 实际 case 判断类别是否已覆盖 |
| `test-assets/vision/golden/intake/README.md` | 新增：Intake 流程说明 |
| `test-assets/vision/golden/README.md` | 修改：增加 Intake 流程章节 |
| `server/src/__tests__/golden-intake.test.ts` | 新增：Intake 测试 |
| `docs/PHASE9.8.5_DATASET_INTAKE_REPORT.md` | 本报告 |

---

## 2. 新增能力

### 2.1 Intake 流程文档

新增 `test-assets/vision/golden/intake/README.md`，说明：

- 图片放置位置：`test-assets/vision/golden/intake/`
- JSON 标注流程：每张图片对应同名 `.json`
- 命名规则：`{subject}-{type}-{seq}.jpg`
- 提交前检查步骤
- 只暂存，不自动合并

### 2.2 Intake Validation CLI

新增命令：

```bash
npx tsx server/src/vision/benchmark/runGoldenIntakeCheckCli.ts
```

检查：

- 新增图片
- 对应 JSON 是否存在
- 标注合法性
- 图片是否存在
- 合并后 coverage 变化

只报告，不修改任何数据。

### 2.3 Coverage 更新检查

CLI 输出：

- 新增 case 数量
- 新增科目
- 新增题型
- 当前覆盖率 → 合并后覆盖率
- 覆盖率变化 delta

当前空 intake 运行结果：

```text
发现图片: 0
合法新增 case: 0
覆盖率变化: 36% → 36% (0.0%)
```

---

## 3. 测试结果

新增测试文件：

```text
server/src/__tests__/golden-intake.test.ts
```

覆盖：

- 新增合法 case
- 缺少标注 JSON
- 图片缺失
- 非法分类
- coverage 变化

执行结果：

```bash
npx jest --runInBand
```

- **Test Suites: 63 passed, 63 total**
- **Tests: 911 passed, 911 total**（原 906 + 新增 5）
- Snapshots: 0 total

类型检查：

```bash
npx tsc -p server/tsconfig.json --noEmit   # 0 errors
npx tsc --noEmit                            # 0 errors
```

---

## 4. 当前限制

1. **Intake 仅支持“图片 + 同名 JSON”配对模式**
   - 当前不扫描散落在 `test-assets/vision/` 根目录且未纳入 dataset 的图片。
   - 未来如需自动发现根目录新图，可扩展扫描范围。

2. **Coverage 变化为模拟计算**
   - 只基于 intake 目录中的合法 case 模拟合并，不会真正修改 `dataset.json` 或 `coverage-plan.json`。
   - 最终合入仍需人工执行。

3. **命名规则为建议规范**
   - CLI 不强制文件名必须匹配 `{subject}-{type}-{seq}`，但文档建议遵循。

4. **不自动更新 coverage-plan**
   - 新 case 合入后，需要人工同步更新 `coverage-plan.json` 的覆盖状态。

---

## 5. 约束确认

- 未修改 Vision Prompt / Provider 调用 / 模型
- 未增加图片预处理
- 未修改 normalize / quality
- 未修改 DeepSeek Prompt
- 未修改数据库 / API / UI
- 未新增业务功能
- 未生成伪造测试图片
- 未自动修改人工标注

---

*Phase 9.8.5 完成，停止，等待下一步指令。*
