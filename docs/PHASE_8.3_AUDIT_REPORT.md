# Phase 8.3 Audit Report

> 审计日期：本报告由质量审计任务生成
> 审计范围：server/、src/、docs/（冻结开发，仅检查；只读审计，除本报告外零代码改动）
> 基线：Phase 8.3 完成状态（Jest 735/735）

---

## 1. Code Health —— PASS

```
Code Audit Report

TypeScript:
Server: 0 errors（npx tsc -p server/tsconfig.json --noEmit）
Client: 0 errors（npx tsc --noEmit）

发现问题:
严重: 0
中: 4
低: 8
```

**中等（记录，建议后续修复，非本次范围）**
1. 前端 `src/api/ai.ts` 的 `AnalyzeResult` 未声明后端已返回的 `visionQuality` / `visionConsensus` / `analysisWarnings` → `src/features/vision/visionFlow.ts:38-46` 用 `as Record<string, unknown>` 类型绕过读取（功能正常，失去类型安全）。
2. 分析缓存 key 明文拼接题干与学生答案（`analysisCache.ts buildAnalysisCacheKey`），与注释「不缓存用户隐私」矛盾（仅内存、不落盘、不打印，泄露风险低）。
3. `/api/ai/analyze` 路由单请求耦合 Vision + DeepSeek：DeepSeek 失败时整个请求失败，已识别成功的 Vision 结果不返回客户端，用户需重跑 Vision（浪费额度、体验差）。
4. 错误分类系统（`classifyErrorPattern` → `type/errorConfidence/needsReview`）**未接入 analyze 响应**：后端生成了分类结果，但响应不含这些字段，前端完全不可达，「AI 错误诊断」展示闭环未完成。

**低**
5. 生产代码 2 处 `as any`：`deepseek/client.ts:131`（错误对象 code 检查）、`vision/GeminiVisionProvider.ts:181`（Error.cause 访问）——可改但低风险。
6. `analysis.ts buildVisionPrompt` 中 Phase 7 遗留 `[BUILD_PROMPT]` 诊断日志，每次分析打印字段名与数量（不含 Key/内容），属噪音。
7. `server/src/index.ts` 无全局 `unhandledRejection` / `uncaughtException` 兜底；CORS `origin: true`（开发期配置，上线需收紧）。
8. `MistakeDetailScreen.tsx` `handleReviewConfirm` 中 `subjectNameOf(data?.subjectId as never)` 使用 `as never` 断言（运行时可选链有保护）。
9. Prompt 注入理论风险：题目文本直接拼接进 Prompt（错题场景、输出严格 JSON 校验，风险低）。
10. docs/ 阶段报告止于 Phase 4.2，Phase 5–8.x 阶段报告未落盘；git 提交止步 Phase 4.0 baseline（Phase 5–8 代码全部未提交）。
11. `trainingService.generateSimilarQuestion` 本地 stub 死代码（已由服务端 question 接口接通）。
12. `vision/benchmark/runBenchmarkCli.ts` 使用单 Provider 且识别无局部 try/catch（CLI 场景可接受）。

**是否需要修复：** 无严重 Bug 需立即修复；中等问题建议下一阶段按序处理（见 §11）。

## 2. Encoding —— PASS

```
Encoding Audit

检查文件数量: 198（ts / tsx / json / md，排除 node_modules/.expo/.git）
乱码文件: 0
损坏内容: 0
是否通过: PASS
```

- 全项目扫描 `??? / � / Ã / Â / æ / å / ç` 等乱码模式：0 命中。
- 已生成的 `server/AI_ANALYSIS_REPORT.md`、`VISION_RISK_REPORT.md` 中文正常、Markdown 结构正常。
- `REAL_AI_ANALYSIS_REPORT.md` / `ERROR_CLASSIFICATION_MATRIX.md` / `PROMPT_COMPARE_REPORT.md` 由真实运行（`npm run benchmark:analysis:real`，需 DEEPSEEK_API_KEY）生成，生成逻辑已由测试覆盖，编码路径与前者一致（UTF-8 写入）。

## 3. API Compatibility —— PASS（功能安全）/ 类型缺口若干

```
Field Compatibility Report

PASS:
- needsHumanReview（visionFlow.ts:36 可选链 + 严格相等）
- analysisWarnings（visionFlow.ts:43-46 Array.isArray 保护）
- answerSource（visionFlow.ts:80 typeof + 'unknown' 兜底）
- summary / avoidMethod / nextTraining（MistakeDetailScreen typeof === 'string' + truthy + cleanAiText）
- structuredKnowledgePoints（knowledgeExtractor.ts Array.isArray + 逐项 name 校验）
- 旧数据缺新字段：全部读取点有 ?. / typeof / Array.isArray / 兜底值，不 crash、无 undefined 页面、无空白组件

FAIL（声明但未消费 / 类型缺口）:
- ai.ts 未声明 visionQuality / visionConsensus / analysisWarnings（visionFlow 用 as Record 绕过）
- AnalysisOutput.solution 前端已声明但 UI 未读取（与同组 summary/avoidMethod/nextTraining 不一致）
- errorEvidence / errorPatterns / learningSummary / subject / questionType / correctAnswer（分析侧）未消费
- errorType / errorConfidence / needsReview：后端分类未接入 analyze 响应，前端不可达（字段名 type 与预期 errorType 不一致）
- knowledgeTrend / importance / relatedQuestions：后端生成，前端未消费
- recommendationReasonDetail / recommendedAction：后端生成，前端未消费
- questionTypeConfidence / structureConfidence / studentAnswerConfidence：声明未使用

风险:
- 无 crash / 无 undefined 页面错误 / 不影响旧错题（旧数据安全）
- 风险集中在「功能覆盖缺口」：AI 错误诊断、知识趋势、推荐理由等展示层未接线（Phase 8 目标部分未闭环），需在后续阶段补齐 UI 消费
```

## 4. Prompt Quality —— PASS

```
Prompt Audit

v1（生产默认）:
- buildPrompt（文本模式）与 buildVisionPrompt（单题/多题）JSON schema 字段完整：
  knowledgePoints / errorReason / difficulty / analysis（必填）+ structuredKnowledgePoints /
  errorPatterns / learningSummary / subject / questionType / correctAnswer / summary /
  solution / avoidMethod / nextTraining / errorEvidence（全部可选）
- 旧格式兼容：必填字段仍为旧结构，可选字段缺失不失败（validateAnalysisJson 缺省容忍）
- 15 条「要求」覆盖全部字段，含 errorEvidence 具体性约束（Phase 8.1）

v2（Phase 8.3 强化版）:
- errorEvidence 要求逐字引用学生答案/解题过程原文，禁止改写编造 ✓
- solution 要求分步骤列出（第1步/第2步…）✓
- avoidMethod 禁止"多练习""认真学习"等空泛建议，要求可执行操作 ✓
- correctAnswer 要求重新推导并给出推导依据 ✓
- 仅追加于单题模式；analyzeFromVisionOutput 默认 v1，生产行为不变

检查:
- JSON 示例格式：buildPrompt / 多题分支 / 单题分支三处一致，含 errorEvidence 对象数组示例 ✓
- 字段名称与 AnalysisOutput 类型完全一致 ✓
- 无漏字段（必填 4 项 + 可选 11 项全部覆盖）✓
- Prompt 注入风险：题目文本为用户输入拼接（低风险，输出经 validateAnalysisJson 严格校验）
- 遗留：buildVisionPrompt 含 [BUILD_PROMPT] 调试日志（噪音，建议移除）

问题: 无功能性问题；1 项低风险（注入理论风险）+ 1 项噪音（诊断日志）
```

## 5. Cache Safety —— PASS（1 项中等问题）

```
Cache Audit

安全:
- key 结构 version|promptHash|question|answer ✓
- SHA-256 稳定：同 prompt 同 64 位 hex，不同 prompt 不同 hash ✓
- Prompt 变化自动失效：v1/v2 相同输入实测不同 key，互不污染 ✓
- 空问题安全：不 crash；多题模式空 questionText 由 promptHash（含全部题目内容）兜底防碰撞 ✓
- 超长题目：Map key 无长度限制，MAX_ENTRIES=200 上限内存可控 ✓
- 旧缓存兼容：SHA-256 升级后旧 FNV key 查询返回 null，安全失效不误用 ✓
- TTL 24h + 超限淘汰最旧 ✓

问题（中）:
- key 明文包含题干与学生答案（与「不缓存用户隐私」注释矛盾）。仅存内存、不落盘、不打印，
  泄露风险低；建议将 question/answer 段改为 hash。

建议:
- 将 buildAnalysisCacheKey 的 question/answer 段改用 hashPrompt 摘要
- 移除或降级 [BUILD_PROMPT] 诊断日志
```

## 6. Benchmark Safety —— PASS

```
Benchmark Safety Report

PASS:
- Phase 7.8 Vision Benchmark：只评估不修改结果；不写数据库；CLI 只读本地 test-assets 图片 ✓
- Phase 8.1 Analysis Benchmark：纯规则评估，不调真实 API；不写库；不改错题数据 ✓
- Phase 8.2 Real Benchmark：真实调 DeepSeek；不写库；每次运行清缓存与矩阵/失败记录；
  API 失败转 skipped 不计入准确率分母；运行前清空上一次数据 ✓
- Phase 8.3 Dataset Benchmark：validateRealBenchmarkDataset 缺失必填字段禁止运行；
  CLI --dataset 坏 JSON / 字段缺失均在调 API 前退出（已实测 exit 1）✓
- API Key：只读 DEEPSEEK_API_KEY / DASHSCOPE_API_KEY / GEMINI_API_KEY 环境变量；
  client 日志脱敏（只打印 configured: true，不打印 Key）✓
- 失败隔离：runner 永不 throw（失败转 skipped），不影响正常服务 ✓
- CLI：缺 Key 明确报错退出；参数错误（--dataset 不存在）安全退出 ✓

FAIL: 无
```

## 7. AI Pipeline —— PASS（1 项中等问题）

```
Pipeline Audit

PASS:
- 高风险（needsHumanReview / quality=poor / analysisWarnings 非空）→ shouldEnterReview=true → 进入人工确认 ✓
- 低风险 → 直接分析保存 ✓
- Review 不重复调用 Vision：analyzeReview 只重跑 DeepSeek（review.ts 明确禁止重跑 Vision）✓
- 用户修改结果优先级最高：buildReviewedVisionResult 以人工确认字段覆盖并清除 needsHumanReview ✓
- 保存失败不破坏数据：persistAnalysis 抛错被 catch → Alert，SQLite update 原子性 ✓
- 画像更新失败不阻塞主流程（refreshProfile 静默 catch）✓

问题（中）:
- DeepSeek 失败会丢失已识别的 Vision 结果：/api/ai/analyze 单请求耦合 Vision+DeepSeek，
  失败时前端仅提示错误，需重跑完整流程（浪费 Vision 调用）。建议：失败时仍返回 visionResult
  + 错误标记，前端可先保存识别结果。
```

## 8. Test Result

```
Test Result

Suites: 51
Tests:  735
Failed: 0
原因: 无失败（无真实 Bug / 环境 / mock 问题）
```

## 9. Found Issues

**严重问题：** 无

**中等问题：**
1. 前端 `ai.ts` 类型缺口：`visionQuality` / `visionConsensus` / `analysisWarnings` 未声明（cast 绕过）
2. 缓存 key 明文含题干与学生答案（隐私注释矛盾）
3. DeepSeek 失败丢 Vision 结果（analyze 单请求耦合）
4. 错误分类 / 知识趋势 / 推荐理由等 Phase 8 增强字段前端未消费（展示层未接线）
5. `AnalysisOutput.solution` 前端漏读（同组字段不一致）

**低风险问题：**
- 2 处生产 `as any`、`[BUILD_PROMPT]` 诊断日志、无全局 unhandledRejection、CORS 开发配置、
  `as never` 断言、Prompt 注入理论风险、docs 阶段报告缺失（Phase 5–8）、git 未提交（Phase 5–8）、
  本地 stub 死代码、学习计划 AI 建议 stub

## 10. Remaining Roadmap

**已完成（代码 + 测试）：**
- Phase 0–4.2（含正式报告）
- Phase 5–8.3：Vision 全链路（共识/质量/人工复核/benchmark）、DeepSeek 分析（缓存/证据质量/Prompt A-B）、
  错误分类三层评分、知识画像（knowledgeLink/knowledgeTrend）、复习推荐（recommendationReasonDetail）、
  Real/Dataset Benchmark、自适应训练（推荐引擎/训练/答题）、学习计划（planner，AI 建议为模板）
- 错题系统（Phase 3/3.5）：完成
- 知识画像（Phase 6.4/6.5）：完成
- 自适应训练：基本完成
- 学习计划：基本完成（AI 建议未接 DeepSeek）

**未完成：**
| 编号 | 任务 | 状态 | 优先级 | 依赖 | 影响上线 |
|---|---|---|---|---|---|
| V-1 | 数学主观题误判（math-calculation-001.jpg） | 已有规则防护（mathRecognition）+ 风险报告记录，真实样本未全部通过 | 高 | 真实图片回归 | 是 |
| A-1 | 真实 DeepSeek 端到端验证 + 真实 Benchmark 报告 | 未运行（无 Key） | 中 | 真实 API Key | 部分 |
| E-1 | 错误分类/证据/趋势/推荐理由前端展示接线 | 未做 | 中 | 后端字段接入 analyze 响应 | 部分 |
| B-1 | 数据备份/导出/导入 + 云同步 | 无代码 | 中 | 文件系统打包 | 否 |
| S-1 | 全站搜索（FTS） | 无代码 | 低 | — | 否 |
| U-1 | 管理后台 | 无代码无规划 | — | — | 否 |
| U-2 | 用户系统（注册/登录/账号） | 无代码无规划 | — | — | 否 |
| T-1 | 本地 stub 死代码清理 | 死代码 | 低 | — | 否 |
| T-2 | 学习计划 AI 建议接 DeepSeek | stub | 低 | DeepSeek | 否 |
| D-1 | Phase 5–8 阶段报告落盘 + git 提交 | 未做 | 低 | — | 否 |

## 11. Next Recommended Phase（建议，不执行）

建议下一阶段为 **Phase 9 —— AI 分析质量闭环与上线前加固**（优先提升真实效果而非新功能）：

1. **E-1 字段接线（中优先）**：后端 analyze 响应补 `errorType/errorConfidence/needsReview/errorEvidence/solution` 等字段，前端 ai.ts 补声明（visionQuality/visionConsensus/analysisWarnings），实现「AI 错误诊断」展示闭环——这是 Phase 8 目标的收尾，直接提升用户价值。
2. **A-1 真实验证**：配置 DEEPSEEK_API_KEY 运行 `benchmark:analysis:real --compare`，用真实数据跑六段式报告与 Prompt A/B，据结果迭代 Prompt v2。
3. **V-1 真实回归**：补充数学主观题真实样本跑 Vision Benchmark，确认防护规则有效。
4. **中等问题修复（最小改动）**：缓存 key 内容段 hash、ai.ts 类型补齐、[BUILD_PROMPT] 日志移除、analyze 失败时返回 Vision 结果。
5. **D-1 工程收尾**：Phase 5–8 阶段报告落盘 docs/，git 提交（当前 Phase 5–8 代码全部未提交，风险高）。

不建议在本阶段新增功能（管理后台/用户系统/搜索等），应在质量闭环与真实验证完成后按优先级推进。

---

*本报告由只读审计生成；除本文件外未修改任何代码、测试、数据库或数据。*
