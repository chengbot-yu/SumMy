# PHASE 9.6 DATA FIX REPORT —— 数据处理问题修复

> 日期：本次交接任务完成时
> 范围：仅修复 Phase 9 后遗留的两个数据处理问题，未新增业务方向、未修改 Prompt、未修改数据库 migration、未修改 UI。

---

## 1. 修复原因

### 1.1 errorReason 长度限制导致整题失败

真实 Vision 基准测试（`docs/REAL_VISION_CAPABILITY_REPORT.md`）发现：

- `server/src/deepseek/analysis.ts` 的 `validateAnalysisJson` 对 `errorReason` 设置 500 字符硬上限；
- 当 DeepSeek 对数学等题目输出较长错因分析时，校验直接返回 `INVALID_AI_RESPONSE: errorReason 超过 500 字符`；
- 结果是整题分析失败，即使其余字段都有效。

限制位置排查结论：

| 位置 | 是否存在硬限制 | 处理 |
| --- | --- | --- |
| 类型定义 `AnalysisOutput.errorReason` | 无长度限制 | 无需修改 |
| 校验 `validateAnalysisJson` | 500 字符硬限制并导致失败 | **本次修复** |
| Vision normalize | 不处理 `errorReason` | 无需修改 |
| API schema / 客户端类型 | 无长度限制 | 无需修改 |
| 数据保存层 SQLite `error_reason TEXT` | 无长度限制 | 无需修改 |
| Prompt 中“不超过500字” | 属于生成提示，非代码硬限制 | 未修改（遵守不修改 Prompt 约束） |

### 1.2 编号答案字符串未拆分为多题答案数组

真实场景中 Vision 可能直接输出：

- `"1.A 2.B 3.C"`
- `"1.A\n2.B\n3.C"`
- `"①A②B③C"`
- `"A B C D"`
- `"B D B D A C A B B B"`

原 `normalize.ts` 只从 `studentWork` 解析部分编号格式，没有把 `studentAnswer` 中合并的答案列表拆成 `studentAnswers` 数组，导致多题答案被当成单个字符串保存。

---

## 2. 修改文件列表

| 文件 | 改动 |
| --- | --- |
| `server/src/deepseek/analysis.ts` | 新增 `ERROR_REASON_MAX_LENGTH` / `truncateErrorReason`；`validateAnalysisJson` 超长自动截断并返回 `warnings`；`AnalyzeResult` 支持 `warnings`；`analyzeQuestion` / `analyzeFromVisionOutput` 透传 warnings |
| `server/src/routes/analyze.ts` | `/api/ai/analyze` 响应的 `analysisWarnings` 合并 DeepSeek 校验 warnings |
| `server/src/routes/review.ts` | `/api/ai/analyze/review` 响应的 `analysisWarnings` 合并 DeepSeek 校验 warnings |
| `server/src/vision/normalize.ts` | 新增统一拆分函数 `parseStudentAnswerString`（含圈号、无编号字母列表）；`normalizeVisionOutput` 对 `studentWork` 和 `studentAnswer` 均执行统一拆分 |
| `server/src/__tests__/analysis-validation.test.ts` | 新增 errorReason 超长不失败、自动截断、warning、直接截断函数测试 |
| `server/src/__tests__/normalize.test.ts` | 新增统一答案拆分格式测试与 normalize 集成测试 |
| `docs/PHASE9.6_DATA_FIX_REPORT.md` | 本报告（新增） |

未修改：数据库 migration、SQLite/Repository/Service 架构、Vision Pipeline、Prompt、UI、training/planner 遗留代码。

---

## 3. 技术方案

### 3.1 errorReason：从“超限失败”改为“超限自动修正 + warning”

- 保留原安全上限 `ERROR_REASON_MAX_LENGTH = 500`，不允许无限增长。
- 新增 `truncateErrorReason(reason)`：
  - 长度不超过 500 时原样返回；
  - 超过时保留开头主体 + 结尾关键信息，中间用 `…[已截断]…` 连接；
  - 截断后总长度不超过 500。
- `validateAnalysisJson` 变更：
  - 原来：`errorReason.length > 500` → 返回 `{ valid: false, error: 'errorReason 超过 500 字符' }`；
  - 现在：超长 → 自动截断 → 返回 `{ valid: true, output, warnings }`；
  - 同时 `console.warn('[ANALYSIS_VALIDATION] ...')` 记录日志。
- `AnalyzeResult` 增加可选 `warnings`，并在两个分析入口（`analyzeQuestion` / `analyzeFromVisionOutput`）透传。
- 两个 API 路由（`analyze.ts` / `review.ts`）将 DeepSeek 校验 warnings 合并进已有 `analysisWarnings`，客户端无需新增接口字段即可感知“内容已被截断”。

效果：

```text
字段超限 → 整题失败
    ↓
字段超限 → 安全截断 → 正常保存 + warning
```

### 3.2 编号答案字符串：统一拆分函数

新增 `parseStudentAnswerString(text)`，统一输出 `VisionStudentAnswer[]`：

```ts
interface VisionStudentAnswer {
  questionNo: number;
  answer: string;
}
```

支持格式：

| 输入 | 输出 |
| --- | --- |
| `1.A 2.B 3.C` | `[{questionNo:1,answer:'A'}, ...]` |
| `1.A\n2.B\n3.C` | 同上 |
| `①A②B③C` | `[{questionNo:1,answer:'A'}, ...]`（支持 ①-⑳） |
| `A B C D` | `[{questionNo:1,answer:'A'}, ...]`（无编号时从 1 开始） |
| `B D B D A C A B B B` | 10 个编号答案 |

实现细节：

- 优先复用已有 `parseNumberedAnswers` 解析阿拉伯数字编号；
- 其次使用新增 `parseCircledAnswers` 解析圈号；
- 最后使用新增 `parseBareLetterAnswers` 解析无编号单字母列表；
- 单题答案（如 `A`）不会误拆成多题列表；
- `normalizeVisionOutput` 在 `studentAnswers` 为空时，对 `studentWork` 和 `studentAnswer` 都调用统一拆分；
- 拆分出多条答案后，沿用现有“多题答案非空时清空顶层 `studentAnswer`”的保护逻辑，避免单条答案污染多题结果。

未修改数据库结构：`studentAnswers` 仍是现有 Vision 结果 JSON 内的可选数组字段。

---

## 4. 测试结果

执行命令：

```bash
npx jest --runInBand
```

结果：

- **Test Suites: 58 passed, 58 total**
- **Tests: 869 passed, 869 total**（原 856 + 新增 13）
- Snapshots: 0 total

新增针对性测试：

- `analysis-validation.test.ts`
  - `errorReason` 恰好等于 500 字符：不截断、无 warning、通过；
  - `errorReason` 超过 500 字符：不再失败、自动截断、保留首尾、包含 warning；
  - `truncateErrorReason` 直接截断：长度安全、保留首尾、包含标记；
  - 短文本原样返回。
- `normalize.test.ts`
  - `parseStudentAnswerString` 覆盖 `1.A 2.B 3.C`、`1.A\n2.B\n3.C`、`①A②B③C`、`A B C D`、真实 10 题 `"B D B D A C A B B B"`、单题 `"A"` 不拆分；
  - `normalizeVisionOutput` 集成：`studentAnswer` 为编号答案字符串时拆成 `studentAnswers` 并清空顶层 `studentAnswer`。

类型检查（非构建，仅确认类型安全）：

```bash
npx tsc -p server/tsconfig.json --noEmit   # 0 errors
npx tsc --noEmit                            # 0 errors
```

---

## 5. 风险说明

1. **errorReason 截断可能丢失中间细节**
   - 已采用“保留开头 + 结尾”策略，并通过 `analysisWarnings` 告知调用方内容被截断。
   - 该字段用于展示错因，不会影响数据库完整性；如后续需要更完整错因，可调整上限或由产品决定是否提升模型输出约束。

2. **无编号字母列表存在歧义**
   - `A B C D` 这类输入假设每项为 A-H 单字母答案，并按顺序从 1 开始编号。
   - 若真实场景出现“多选答案合并为一个 token（如 `AB`）”或没有分隔符的连续字母，不会误拆；目前只处理由空白/逗号/顿号等分隔的单字母 token。

3. **圈号支持范围有限**
   - 当前支持 ①-⑳；超过 20 题的圈号输入不会拆分，但会保留原 `studentAnswer` 字符串，不造成失败。

4. **历史缓存无 warnings**
   - 本次修复前生成的 `analysisCache` 缓存对象没有 `warnings` 字段；命中旧缓存时不会补发截断 warning，但不会影响正常保存。
   - 缓存 key 未变化，旧缓存仍可复用。

5. **未扩大任务范围**
   - 未修改 `analysis` 的 2000 字符校验、未改 Prompt、未改 migration、未动 UI，避免无关重构。

---

*Phase 9.6 数据处理修复完成，等待下一步指令。*
