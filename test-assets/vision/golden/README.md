# Golden Dataset（Phase 9.8.1）

本目录用于 Vision Reliability Validation 与 Golden Benchmark 回归验证。

## 文件说明

| 文件 | 说明 |
| --- | --- |
| `schema.json` | Golden 标注 schema（JSON Schema 格式） |
| `dataset.json` | 当前真实图片 Golden 标注数据 |
| `coverage-plan.json` | 目标覆盖矩阵（20 case 规划，记录缺失项） |
| `TEMPLATE.json` | 新增 Golden case 模板 |
| `README.md` | 本说明 |

## 当前规模

- 当前真实图片 Golden case：**4**
- 目标设计容量：**至少 20**
- 当前未获得更多真实脱敏图片，因此不伪造图片；缺失项记录在 `coverage-plan.json`。

## 指标定义

- **subject accuracy**：Vision 输出 `subject` 与 Golden `subject` 一致的比例。
- **questionType accuracy**：Vision 输出 `questionType` 与 Golden `questionType` 一致的比例。
- **questionText availability**：Vision 输出 `questionText` 非空的比例。
- **answer extraction rate**：在 Golden 标记 `expectsAnswer=true` 的图片中，成功提取到 `studentAnswer` 或 `studentAnswers` 的比例。

## 新增图片规范

新增一个 Golden case 时：

1. 将脱敏真实图片放入 `test-assets/vision/`（不要伪造图片）。
2. 在 `dataset.json` 的 `cases` 数组新增一项，必须包含：
   - `id`：唯一 ID
   - `imagePath`：相对项目根目录的图片路径
   - `subject`：期望科目
   - `questionType`：期望题型
   - `expectsQuestionText`：是否应识别出题干
   - `expectsAnswer`：是否应提取到学生答案
3. 可选字段：
   - `category`：覆盖分类，如 `math-choice` / `japanese-reading`
   - `notes`：人工备注
4. 更新 `coverage-plan.json` 中对应覆盖状态。
5. 不要修改 schema 中已存在字段的含义；如需新增字段，先更新 `schema.json` 和 `server/src/vision/benchmark/goldenBenchmarkTypes.ts`。

## 数据校验

新增/修改 Golden Dataset 后，可运行校验：

```bash
npx tsx -e "import { validateGoldenDatasetFile } from './server/src/vision/benchmark/goldenDatasetValidator'; const r = validateGoldenDatasetFile(); console.log(r.valid ? 'VALID' : 'INVALID'); console.log(r.errors); console.log(r.warnings);"
```

校验内容包括：

- dataset 文件是否存在、JSON 是否可解析
- 图片文件是否存在
- 必填字段是否完整
- subject 是否合法
- questionType 是否合法
- questionCount 是否为正整数
- case id 是否重复

校验只报告错误，不自动修复数据。

## 覆盖报告

生成当前 Golden Dataset 覆盖报告：

```bash
npx tsx server/src/vision/benchmark/runGoldenCoverageCli.ts
```

输出：

```text
docs/PHASE9.8.4_GOLDEN_COVERAGE_REPORT.md
```

报告包含当前 case 数量、科目/题型分布、已覆盖类别、缺失类别、标注完整率、图片存在率、类别覆盖率。

## 新增图片 Intake 流程

新增真实图片请使用 intake 暂存区：

```text
test-assets/vision/golden/intake/
```

流程说明见 `intake/README.md`。检查命令：

```bash
npx tsx server/src/vision/benchmark/runGoldenIntakeCheckCli.ts
```

检查项包括：

- 新增图片是否都有对应 JSON
- 标注是否合法
- 图片是否存在
- 合并后 coverage 变化

Intake 只报告，不自动修改数据。

## 约束

- Golden 数据仅用于评估，不用于修改模型/Prompt/业务逻辑。
- 图片均为项目内已有脱敏测试图片，不包含用户隐私。
- 不伪造图片、不把文本用例当作真实图片。
