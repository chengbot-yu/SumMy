# CODE_CHANGE_REVIEW.md

> 阶段6.1：代码变更审查

## 修改文件清单

### Phase 8.3（基础结构）
| 文件 | 修改 | 原因 | 风险 | 验证 |
| --- | --- | --- | --- | --- |
| `server/src/database/migrations/006_papers.ts` | 新增 | 试卷存储表 | 低（新表） | ✅ 迁移测试通过 |
| `server/src/database/types.ts` | 新增 PaperRow/PaperQuestionRow | 类型定义 | 无 | ✅ TSC |
| `server/src/database/repositories/PaperRepository.ts` | 新增 | 试卷 CRUD | 无 | ✅ 测试通过 |
| `server/src/database/repositories/PaperQuestionRepository.ts` | 新增 | 试卷题目快照 | 低（含 formulaText 扩展） | ✅ 测试通过 |
| `server/src/database/repositories/MistakeSelectionRepository.ts` | 新增 | 素材只读查询 | 低 | ✅ 测试通过 |
| `src/database/repositories/PaperQuestionRepository.ts` | 新增（客户端） | 试卷题目 | 无 | ✅ 测试通过 |
| `src/database/repositories/PaperRepository.ts` | 新增（客户端） | 试卷管理 | 无 | ✅ 测试通过 |
| `src/features/paper/paperGenerator.ts` | 新增 | 规则组卷引擎 | 低（事务写入） | ✅ 测试通过 |
| `src/features/paper/paperFlow.ts` | 新增 | 流程编排 | 无 | ✅ 测试通过 |
| `src/features/paper/pdf/paperPdfGenerator.ts` | 新增 | A4 PDF 生成 | 低（expo-print 依赖） | ✅ 测试通过 |
| `src/features/paper/ui/PaperCreateModal.tsx` | 新增 | 创建试卷弹窗 | 无 | ✅ TSC |
| `src/screens/SubjectMistakesScreen.tsx` | 修改 | 选择模式 | 低（向后兼容） | ✅ 测试通过 |
| `src/screens/HomeScreen.tsx` | 修改 | 移除今日复习占位 | 无 | ✅ TSC |
| `src/navigation/RootNavigator.tsx` | 修改 | 移除 Training Tab | 低（5→5 Tab） | ✅ TSC |

### Phase 9（Vision 稳定性修复）
| 文件 | 修改 | 原因 | 风险 | 验证 |
| --- | --- | --- | --- | --- |
| `server/src/vision/QwenVisionProvider.ts` | 修改 | sanitize + debug 日志 + Prompt 规则 | 低 | ✅ 测试通过 |
| `server/src/vision/types.ts` | 修改 | AnswerSource 增加 none | 低 | ✅ 测试通过 |
| `server/src/vision/visionQuality.ts` | 修改 | 主观题豁免 calculation+none | 低 | ✅ 测试通过 |
| `server/src/vision/normalize.ts` | 修改 | extractFinalAnswerFromWork + 单题同步 | 低 | ✅ 测试通过 |
| `server/src/vision/consensus/visionConsensus.ts` | 修改 | none 豁免 review | 低 | ✅ 测试通过 |
| `server/src/vision/benchmark/benchmarkTypes.ts` | 修改 | ExpectedAnswerSource 加 none | 无 | ✅ TSC |
| `server/src/deepseek/analysis.ts` | 修改 | extractJsonFromText + maxTokens 4096 + debug | 低 | ✅ 测试通过 |
| `server/src/deepseek/client.ts` | 修改 | finish_reason 日志 | 无 | ✅ 测试通过 |
| `server/src/deepseek/analysisCache.ts` | 修改 | hashPrompt SHA-256 | 低 | ✅ 测试通过 |
| `server/src/routes/analyze.ts` | 修改 | [VISION_DEBUG] 诊断日志 | 无（仅 console.log） | ✅ 测试通过 |
| `server/src/vision/benchmark/benchmarkTypes.ts` | 修改 | ExpectedAnswerSource 加 none | 无 | ✅ 测试通过 |

### 无关修改（未引入风险）
- 无功能删除
- 无数据库结构破坏
- 无 API 接口变更
- 无前端业务逻辑破坏

### 残留项
- `dev-build.apk`（189MB）未跟踪，*.gitignore 已含规则，不影响 Git
- `._server.log` 已清理
