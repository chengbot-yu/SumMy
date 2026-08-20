# CODE_HEALTH_REPORT —— 代码卫生检查（Phase 9 预实现审计）

> 只读扫描，未删除/修改任何代码。

## 1. TODO / FIXME / 调试残留

| 检查项 | 客户端 src/ | 服务端 server/src/ | 结论 |
| --- | --- | --- | --- |
| TODO / FIXME / HACK / TEMP / TEST ONLY | 0 | 0（全项目） | ✅ 无 |
| debugger | 0 | 0 | ✅ 无 |
| console.log / warn / error（生产代码） | 0 | 仅正式日志（见下） | ✅ 无调试残留 |
| 临时调试块（[BUILD_PROMPT] / GEMINI NETWORK DIAGNOSTIC） | — | 已在 Code Cleanup 阶段删除 | ✅ 已清理 |

**服务端保留的 console（均为正式用途，非调试残留）**：
- `index.ts` 启动日志 / `routes/*.ts` 错误日志（正式错误处理）
- `deepseek/client.ts` / `visionLogger.ts` 正式 logger
- `analyze.ts` `[REQUEST xxx]` 请求级追踪日志（设计用途，标注为可降级）
- CLI 工具输出（runBenchmarkCli / runRealBenchmarkCli / vision-test）

## 2. 未使用文件 / 死代码

| 位置 | 状态 | 说明 |
| --- | --- | --- |
| `src/features/training/ui/SubjectTrainingGroup.tsx` + `TrainingTaskCard.tsx` + `trainingUi.ts` | 保留（用户侧不可达） | 被 `training-ui.test.ts` 引用（taskKey/常量），删除会破坏测试；产品调整后无导航入口 |
| `src/features/training/` 逻辑模块（trainingService/recommendationEngine/QuestionService 等） | 保留（用户侧不可达） | 被对应测试引用 |
| `src/features/planner/`（plannerService/engine 等） | 保留（无 UI） | 被测试引用；无用户侧入口 |
| `TrainingAttemptRepository` / `training_attempts` 表 | 保留 | 数据库结构不破坏；产品调整后停用 |

**结论**：无孤立死文件（全部有测试/数据库引用）；隐藏模块为产品调整的预期结果（符合"不破坏已完成测试"约束）。

## 3. 重复类型定义

| 位置 | 状态 |
| --- | --- |
| `SubjectStat` / `ConfusionEntry` / `pct` | 已在 Technical Debt Cleanup 阶段收敛为 `benchmark/shared.ts` 共享定义 ✅ |
| `errorClassification.ConfusionEntry`（ErrorPatternType 版） | 有意保留（更严格类型，TD-1 记录） |

## 4. 其他卫生项

| 项 | 状态 |
| --- | --- |
| 未使用 import / 变量 | 双端 TSC 0 errors（noUnusedLocals 开启）✅ |
| 生产代码 `as any` | 1 处（`deepseek/client.ts:131` 错误对象 code 检查，低风险）——Gemini 诊断块删除后从 2 处降为 1 处 |
| 锁文件混合（package-lock.json + pnpm-lock.yaml） | 已记录（TD-4），未处理（需确认） |
| 临时文件（tmp/bak/probe） | 无 ✅ |

## 5. 总结

代码卫生**良好**：无 TODO/FIXME/debugger、无调试残留、无临时文件、无孤立死文件；保留模块均为测试引用或数据库结构所需。已知遗留仅 2 项低风险记录（client.ts as any、锁文件混合），不阻塞 Phase 9。

---

*报告结束（只读）。*
