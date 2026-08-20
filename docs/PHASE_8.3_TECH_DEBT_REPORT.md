# Phase 8.3 Technical Debt Report

> 技术债务整理阶段（不开发）：处理审计/清理阶段记录的低风险债务。
> 未新增功能、未修改业务逻辑、未改变 API、未修改数据库与用户数据、未进入 Phase 8.4。

---

## Completed Cleanup

### 1. 类型重复整理（任务一）

**新增共享模块**：`server/src/features/analysis/benchmark/shared.ts`
- `SubjectStat`（六科分类统计：subject/total/correct/accuracy）
- `ConfusionEntry`（混淆矩阵条目：expected/actual/count）
- `pct`（百分比格式化，0-1 → "xx%"）

**收敛改动**（纯类型/工具，0 运行时变更）：
| 文件 | 改动 |
| --- | --- |
| `benchmark/analysisBenchmarkTypes.ts` | 删除本地 `SubjectStat`/`ConfusionEntry` 定义 → import + re-export 共享版（外部引用不受影响） |
| `realBenchmark/realBenchmarkTypes.ts` | `RealBenchmarkSubjectStat` 本地 interface → `type RealBenchmarkSubjectStat = SubjectStat`（保留别名兼容） |
| `realBenchmark/realBenchmarkReport.ts` | 删除本地 `ReportConfusionEntry`（改用共享 `ConfusionEntry`）与本地 `pct`（改 import） |
| `benchmark/analysisBenchmarkReport.ts` | 删除本地 `pct`（改 import） |
| `realBenchmark/promptCompare.ts` | 删除本地 `pct`（改 import） |

**结果**：原 3 套混淆矩阵类型中 2 套（8.1 与 8.2 的 string 版）完全合并为 1 套；`SubjectStat` 两处完全重复合并为 1 处；`pct` 三处重复收敛为 1 处。

### 2. 依赖整理（任务二）

```
Dependency Report
- 未使用依赖: 无（cors/dotenv/express/@react-navigation*/expo*/react-native* 均有实际引用）
- 重复依赖: 无
- 版本异常: 无（均为 ^ 语义化范围）
- 分类讨论: tsx（server/benchmark 运行工具，当前在 dependencies）
  建议: 若生产仅部署 server 且用 production 安装，保留在 dependencies（运行必需）；
        若生产使用构建产物/DevOps 环境安装 devDeps，可移入 devDependencies。
  本次: 保守保留（移动涉及部署行为，未确认不执行）
```

### 3. 锁文件整理（任务三）

```
Lock File Audit
- package-lock.json（418KB，npm 锁文件，处于 modified 状态）
- pnpm-lock.yaml（304KB）+ pnpm-workspace.yaml（377B）存在
- node_modules 布局为 pnpm（node_modules/.pnpm 存在）→ 当前实际使用 pnpm
分析:
- CI 影响: 无 CI 配置可见；若 CI 用 pnpm install --frozen-lockfile → 读 pnpm-lock.yaml ✓；
  若用 npm install → 读 package-lock.json（与 pnpm 依赖树可能不同步，有冲突风险）
- 开发影响: pnpm 可用且为实际布局；误用 npm install 会再次改写 package-lock.json
风险: 中（双锁文件不同步会导致两种包管理器装出不同依赖树）
建议: 统一 pnpm —— 删除 package-lock.json，仅保留 pnpm-lock.yaml。
本次: 未删除（任务要求"不要直接删除"，删除锁文件为破坏性操作，需用户确认后执行）
```

## Remaining Debt（保留项与原因）

| 编号 | 债务 | 状态 | 原因 |
| --- | --- | --- | --- |
| TD-1 | `errorClassification.ConfusionEntry`（ErrorPatternType 版）与共享 string 版并存 | 保留 | 前者类型更严格（枚举字面量），合并会损失类型安全；有意设计 |
| TD-2 | `vision/benchmark/benchmarkReport.ts` 局部 `pct` | 保留 | Vision benchmark 为独立体系（Phase 7.8），跨体系 import analysis 模块增加耦合，收益低 |
| TD-3 | `tsx` 在 dependencies | 保留 | 部署行为未确认；移动分类有生产风险 |
| TD-4 | 双锁文件混合 | 记录待确认 | 建议统一 pnpm（删除 package-lock.json），需用户确认后执行 |
| TD-5 | E-1 前端字段未接线（errorEvidence/errorPatterns/learningSummary/errorType/errorConfidence/needsReview/knowledgeTrend/importance/relatedQuestions/recommendationReasonDetail） | 保留 | 确认非死字段：后端均有生成逻辑与测试；仅前端消费层未建。属功能接线（Phase 9），本阶段禁止开发接线 |

## Frontend Field Debt Report（任务四确认）

- **errorEvidence / errorPatterns / learningSummary**：后端 AnalysisOutput 产出，前端 `ai.ts` 已声明，UI 未展示 → 非死字段，未来接线
- **errorType / errorConfidence / needsReview**：后端 `classifyErrorPattern` 产出，但**未接入 analyze 响应**，前端不可达 → 需后端补字段 + 前端接线（Phase 9 E-1）
- **knowledgeTrend / importance / relatedQuestions**：后端 `knowledgeLink` 产出，前端画像 UI 未消费（客户端用自有 trend 字段）→ 非死字段，未来接线
- **recommendationReasonDetail**：后端 `reviewRecommendation` 产出，前端未消费 → 非死字段，未来接线
- **结论**：全部为"已生成未消费"（功能覆盖缺口），无死字段，无删除必要；统一归入 Phase 9 E-1

## Risk Level

**低**。全部改动为纯类型收敛与共享工具提取（`import type` / 函数 import），无运行时行为变更、无 API 结构变化、无数据库/数据变更。验证结果确认功能不受影响。

## Recommended Future Phase

**Phase 9 —— AI 分析质量闭环与上线前加固**（与审计报告 §11 一致，仅建议不执行）：
1. E-1 前端字段接线（后端 analyze 响应补分类字段 + 前端 ai.ts 类型已就绪 + UI 展示错误诊断）
2. 真实 DeepSeek 端到端验证（benchmark:analysis:real --compare）
3. V-1 数学主观题真实样本回归
4. 锁文件统一（删除 package-lock.json）与 tsx 分类确认
5. Phase 5–8 阶段报告落盘 + git 提交（当前 Phase 5–8 代码全部未提交，风险较高）

## Test Result

```
Before:  Server TSC 0 / Client TSC 0 / Jest 51 suites / 735 tests / 0 failed
After:   Server TSC 0 / Client TSC 0 / Jest 51 suites / 735 tests / 0 failed
是否通过: PASS（测试数量未减少，未修改测试）
```

---

*技术债务整理结束。未进入 Phase 8.4，未增加新功能。*
