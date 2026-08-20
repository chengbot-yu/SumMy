# 项目交接文档（DSH Session 迁移）

> 用途：迁移到新的 DSH session 时，新 agent 仅凭本文档即可恢复完整上下文。
> 生成方式：文件内容均为已有事实整理（未运行任何代码/构建/测试）。
> 项目根目录：`E:\dsh\proj`

---

## 1. 项目目标

**高考全科 AI 错题整理系统**（移动端 Expo React Native + 服务端 Express）。

- **定位**：AI 错题整理 + AI 自动组卷 + A4 打印试卷生成工具
- **明确禁止**：非学习平台——禁止训练/复习/积分/社区功能
- **六科统一是硬约束**：禁止 `if(subject===...)` 单科分支；新字段一律 optional
- **不修改数据库结构/migration**（已冻结的约束）

核心数据链路：

```
图片上传 → QwenVisionProvider（三级 fallback）→ normalize → quality → consensus
        → DeepSeek（analyzeFromVisionOutput）→ SQLite 保存
```

## 2. 当前完成状态

### 已交付阶段（按时间序）
| 阶段 | 内容 | 状态 |
|------|------|------|
| Phase 0–4.0 | 基础：上传/错题 CRUD/科目/知识画像/分析文本 | ✅ git 基线（已跟踪） |
| Phase 5–7 | Vision 管线：Qwen 识别、normalize、质量评分、consensus、benchmark | ✅ 代码完成（未 git 跟踪） |
| Phase 8.1 | 三层错因分类 / evidence 质量 / 分析缓存版本化 | ✅ |
| Phase 8.2 | 真实 benchmark / 失败记录 / 混淆矩阵 | ✅ |
| Phase 8.3 | 数据集校验 / Prompt A-B / SHA-256 | ✅ |
| Phase 9.0–9.5 | 规则组卷引擎 + A4 PDF 导出 + 前端闭环（选错题→组卷→打印） | ✅ |
| Vision 稳定性 | JSON 清洗、confidence 兜底、answerSource=none、studentWork 提取、单题同步、none 豁免、maxTokens=4096 | ✅ 有测试覆盖 |
| P0 | 图片预处理（1280px + JPEG 0.85） | ✅ |
| P1 | 数学主观题 Prompt（MATH SUBJECTIVE RULES 8 条） | ✅ |
| 基准测试 | 真实 Vision 能力基准（4 张真实图片）→ `docs/REAL_VISION_CAPABILITY_REPORT.md` | ✅ 完成 |

### 质量基线（最近一次确认）
- **Jest**：58 suites / 856 tests 全过（`--runInBand`，jest-expo preset）
- **TSC**：`tsc -p server/tsconfig.json --noEmit` = 0 errors；`tsc --noEmit`（客户端）= 0 errors（双端 strict）

### git 状态
- git 基线止于 Phase 4.0；**Phase 5–9 全部代码未跟踪（`??`）** —— 待提交
- `dev-build.apk`（189MB）未跟踪（`*.apk` 已 gitignore）

## 3. 当前目录结构

```
E:\dsh\proj\
├── index.ts                      # 入口（main）
├── app.json / eas.json / tsconfig.json / .gitignore
├── package.json                  # 单包工程（含 server 脚本），name: ai-wrong-question-learner
├── src/                          # Expo RN 客户端
│   ├── api/                      # config.ts / ai.ts
│   ├── core/                     # subjects, uuid, version, aiCleaner, analysisText,
│   │                             # studentAnswers, visionQuestionCount, visionSection, subjectNames
│   │   └── __tests__/
│   ├── database/
│   │   ├── db.ts, types.ts
│   │   ├── migrations/           # 001_initial ~ 006_papers
│   │   └── repositories/         # WrongQuestion, ImageRecord, Settings, KnowledgeProfile,
│   │                             # TrainingAttempt, Paper, PaperQuestion, MistakeSelection
│   ├── features/
│   │   ├── upload/               # picker, permissions, imageSelection, imagePreprocess(新), imageStorage(新), saveQuestion
│   │   ├── vision/               # visionTypes, visionReview, visionMetrics, visionFlow, ui/
│   │   ├── profile/              # 知识画像（knowledgeExtractor, masteryCalculator, profileService）
│   │   ├── training/             # 遗留代码（禁止使用/扩展，见 8.未解决问题）
│   │   ├── planner/              # 遗留代码（同上）
│   │   └── paper/                # paperGenerator, paperFlow, pdf/paperPdfGenerator, ui/PaperCreateModal
│   ├── navigation/               # RootNavigator, MistakeStack
│   └── screens/                  # Home, Upload, Mistakes, MistakeDetail, EditMistakeTitle,
│                                 # Exams, Profile, ImageViewer
├── server/
│   ├── .env                      # 真实 API Key（勿提交/勿外泄）
│   ├── .env.example
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts              # Express 入口（端口 3001）
│       ├── routes/               # analyze.ts, ai.ts, question.ts, review.ts
│       ├── deepseek/             # client.ts, analysis.ts, analysisCache.ts, questionGenerator.ts, types.ts
│       ├── vision/
│       │   ├── QwenVisionProvider.ts   # VISION_PROMPT + MATH SUBJECTIVE RULES + CHOICE MARKING RULES
│       │   ├── GeminiVisionProvider.ts, VisionProvider.ts, VisionProviderFactory.ts
│       │   ├── normalize.ts, visionQuality.ts, types.ts, studentAnswerGuard.ts
│       │   ├── visionLogger.ts, analysisInputValidation.ts, mathRecognition.ts
│       │   ├── consensus/        # visionConsensus.ts, autoCorrection.ts, consensusTypes.ts
│       │   └── benchmark/        # runBenchmarkCli.ts, realBenchmark.ts, benchmarkCases.ts, ...
│       ├── features/analysis/    # errorClassification, errorEvidenceQuality, analysisFailureLogger,
│       │   │                     # knowledgeLink, benchmark/, realBenchmark/
│       ├── features/recommendation/  # reviewRecommendation.ts
│       ├── middleware/           # jsonErrorHandler.ts
│       └── __tests__/            # 全部 phase*/回归测试（api-contract, consensus, normalize, ...）
├── test-assets/vision/           # 真实图片: a3d19e62....jpg(555KB 日语) a4dc49....jpg(124KB 数学)
│                                 # + 10 个 .txt 测试用例文本 + README
├── server/test-images/           # choice-test.jpg(330KB 数学) japanese-question-01.jpg(391KB 日语)
└── docs/                         # 全部阶段报告（见下）
```

**docs/ 关键文档**：
- `REAL_VISION_CAPABILITY_REPORT.md` ← 最新：真实 Vision 基准测试
- `VISION_IMAGE_PREPROCESS_REPORT.md` / `VISION_MATH_SUBJECTIVE_REPORT.md`
- `PHASE_8.3_AUDIT_REPORT.md` / `PHASE_8.3_CODE_CLEANUP_REPORT.md` / `PHASE_8.3_TECH_DEBT_REPORT.md`
- `NEXT_DEVELOPMENT_HANDOFF.md` / `NEXT_DEVELOPMENT_HANDOFF_V2.md`（历史交接）
- `PHASE0-PLAN.md` ~ `PHASE4.0-ACCEPTANCE.md`（基础阶段报告）

## 4. 已修改文件（相对 git 基线）

> git 基线止于 Phase 4.0，以下全部为 Phase 5–9 新增/修改（均未跟踪 `??`）。**新 session 先 `git status` 确认**。

### 服务端（新增）
- `server/src/vision/QwenVisionProvider.ts`（VISION_PROMPT、STUDENT ANSWER DETECTION RULES、CHOICE MARKING RULES、MATH SUBJECTIVE RULES、extractJsonFromText、sanitizeConfidenceValue、sanitizeVisionConfidence）
- `server/src/vision/normalize.ts`（extractFinalAnswerFromWork、单题 studentAnswers 同步 parsedFromWork）
- `server/src/vision/visionQuality.ts`（SUBJECTIVE_TYPES、isNoneCalculation 豁免）
- `server/src/vision/types.ts`（AnswerSource 联合类型）、`studentAnswerGuard.ts`、`visionLogger.ts`、`analysisInputValidation.ts`
- `server/src/vision/consensus/visionConsensus.ts`（shouldSkipReviewForNone）
- `server/src/vision/benchmark/`（真实 benchmark 全套）
- `server/src/features/analysis/`（三层错因分类、evidence 质量、失败记录、realBenchmark、promptCompare、datasetValidator）
- `server/src/deepseek/analysis.ts`（validateAnalysisJson、extractJsonFromText 导出、maxTokens:4096、debugRawDeepSeekOutput）
- `server/src/deepseek/client.ts`（validateResponse finish_reason 警告）
- `server/src/deepseek/analysisCache.ts`（SHA-256、ANALYSIS_CACHE_VERSION='v1'）
- `server/src/routes/analyze.ts`（[VISION_DEBUG] 17 字段诊断块）
- `server/src/__tests__/phase94-regression.test.ts` 等全部 Phase 5–9 测试

### 客户端（新增/修改）
- `src/features/upload/imagePreprocess.ts`（新）：1280px + JPEG 0.85 预处理
- `src/features/upload/imageStorage.ts`（改）：L37 接入 preprocessImage，存 `.jpg`
- `src/features/upload/__tests__/imagePreprocess.test.ts`（新，3 项）
- `src/features/paper/`（新）：paperGenerator.ts / paperFlow.ts / pdf/paperPdfGenerator.ts / ui/PaperCreateModal.tsx
- `src/database/migrations/006_papers.ts`（新）：papers + paper_questions + 快照
- `src/database/repositories/`：PaperRepository / PaperQuestionRepository / MistakeSelectionRepository（新）
- `src/api/config.ts`、`src/api/ai.ts`（改）：组卷/PDF 接口对接
- `src/features/vision/`（改）：visionFlow / visionReview / visionMetrics / ui 系列

### 文档（新增）
- `docs/REAL_VISION_CAPABILITY_REPORT.md`（最新）
- `docs/VISION_IMAGE_PREPROCESS_REPORT.md`、`docs/VISION_MATH_SUBJECTIVE_REPORT.md`
- `docs/PHASE_8.3_*.md`、`docs/CODE_CHANGE_REVIEW.md`、`docs/DEVELOPMENT_REPORT_VERIFICATION.md`

## 5. 已安装插件和配置

### 项目依赖（package.json 已记录）
- Expo SDK `~57.0.14` / RN `0.86.2` / React `19.2.3`
- `expo-print ~57.0.1`、`expo-sharing ~57.0.13`、`expo-image-manipulator ~57.0.11`（`npx expo install` 安装）
- `@types/node ^26.2.0`（**pnpm 补装**，见 7.已解决问题）
- Express `^5.2.1` + cors + dotenv；tsx `^4.23.12`；jest `~29.7.0` + jest-expo `~57.0.4`；TS `~6.0.3`

### 环境配置
- `server/.env`：`DEEPSEEK_API_KEY`、`DASHSCOPE_API_KEY`、`VISION_PROVIDER=qwen`、`PORT=3001`（真实 Key，勿提交/勿粘贴进对话）
- 客户端 API 地址配置在 `src/api/config.ts`

### DSH 宿主插件（profile: web，与本项目无关但环境已装）
- `@feiyang666/dsh-usage-plugin`（usage 统计）
- `@dsh-external/dsh-super-injector`（dev_* 注入器工具族）
- 全部 Cordis 官方插件（agent/session/tools/sandbox/web 等，见 dev_plugin_status）

## 6. 当前运行环境

- **OS**：Windows；Shell 用 **pwsh**（PowerShell 终端中文乱码属已知现象，read 工具读文件正常）
- **工作目录**：`E:\dsh\proj`
- **DSH 检出**：`E:\DeepSeek\deepseek-harness\`（仅用于检查/扩展 DSH 自身）
- **每次 pwsh 调用必须设置**：
  - `$env:npm_config_cache='E:\dsh\.npm-cache'`
  - `$env:EXPO_HOME='E:\dsh\.expo-home'`
- **包管理**：node_modules 为 **pnpm 布局**；`npm install` 会失败（TD-4 mixed lockfiles）——装包必须用 `pnpm add` / `npx expo install`
- **常用命令**（均在 `E:\dsh\proj`）：
  - 类型检查：`npx tsc -p server/tsconfig.json --noEmit` + `npx tsc --noEmit`
  - 测试：`npx jest --runInBand`（jest-expo preset，58 suites / 856 tests）
  - 启动服务端：`npx tsx server/src/index.ts`（端口 3001；日志重定向 `*>` 到临时文件，用完即删）
  - 真实回归：可真实调用（.env 有真 Key；消耗 API 额度，谨慎使用）
- **真实图片资源**（仅 4 张，去重后）：
  - `test-assets/vision/a3d19e62....jpg`（日语完形，555KB）、`a4dc49....jpg`（数学证明，124KB）
  - `server/test-images/choice-test.jpg`（数学，330KB）、`japanese-question-01.jpg`（日语，391KB）
- **临时文件规范**：`._*` 前缀临时文件（`._server.log`/`._vision_*` 等）用后即删

## 7. 已解决的问题（含修复要点，勿重复修）

| 问题 | 修复位置 | 说明 |
|------|----------|------|
| Vision 输出含 ```json 包裹/前后文字 | `QwenVisionProvider.extractJsonFromText` | 取首个 `{` 到末个 `}` |
| confidence=undefined（simple prompt 缺字段） | `sanitizeVisionConfidence` | **undefined→0**，4 字段兜底 |
| 字符串/百分比 confidence（"92"→0.92） | `sanitizeConfidenceValue` | 非法值→null |
| DeepSeek 输出被截断 | `client.ts validateResponse` + `maxTokens:4096` | finish_reason=length 时打警告 |
| JSON.parse 崩溃（嵌套花括号） | `analysis.ts validateAnalysisJson` | 统一走 extractJsonFromText |
| 单题圈选答案被多题防护清空 | `normalize.ts` 单题同步 | parsedFromWork 区分回填/保持清空 |
| answerSource=none 被 consensus 误判 review | `visionConsensus.shouldSkipReviewForNone` | none + confidence≥0.9 豁免 |
| calculation + 空答案被误扣分 | `visionQuality.isNoneCalculation` | answerSource=none 不因空答案扣分 |
| 手写工作区未提取答案 | `normalize.extractFinalAnswerFromWork` | 答:/所以/故/因此/综上 规则 |
| 图片过大导致识别失败 | `imagePreprocess.ts` | resize 1280 + JPEG 0.85，小图不放大 |
| 数学主观题模型自算答案 | VISION_PROMPT MATH SUBJECTIVE RULES | 8 条规则，禁止模型计算 |
| 缓存无版本失效 | `analysisCache` | SHA-256 + `ANALYSIS_CACHE_VERSION='v1'` |
| @types/node 装不上（npm/pnpm 混用损坏） | pnpm 补装 `@types/node@26.2.0` | TSC 恢复 0 errors |
| jest mock hoisting 报错 | 延迟 `mockImplementation` 模式 | 参考 db.test.ts 风格 |

## 8. 未解决的问题（已知、已定位、未修——按"不修改业务代码"原则只记录）

### A. 真实 Vision 基准测试发现（见 `docs/REAL_VISION_CAPABILITY_REPORT.md`）
1. **DeepSeek errorReason 超 500 字符校验失败**（choice-test.jpg）：`validateAnalysisJson` 的 500 字符上限与模型实际输出不匹配，导致整题分析失败 → **代码可靠性问题，待修**
2. **编号答案未拆分**（japanese-question-01.jpg）：模型输出 `"B D B D A C A B B B"` 被存成单个 studentAnswer 字符串而非 studentAnswers 数组 → **代码可靠性问题，待修**
3. **answerSource=none 与 studentWork 非空矛盾**（a4dc49.jpg）：模型输出字段不一致 → 模型能力问题
4. **confidence=0**（japanese-question-01.jpg）：模型未输出 confidence 字段，sanitize 兜底为 0 → 行为已知，可接受
5. **questionText 空 / questionType 误判**（choice-test.jpg 识别全失败；japanese 完形判成 choice）→ 模型能力限制

### B. 基准测试资源缺口
- 任务要求 20 张真实图片（数学10/日语5/其他5），实际仅 **4 张**（去重后）。不可程序化伪造（假测试），需用户提供真实题目照片扩充

### C. 工程遗留
- **git 基线止于 Phase 4.0**，Phase 5–9 全部未跟踪 —— 建议尽快提交基线
- **TD-4 mixed lockfiles**：npm/pnpm 混用损坏 node_modules 的风险仍在，装包严格走 pnpm/expo install
- `dev-build.apk` 189MB 未跟踪（已 gitignore）
- 客户端 `features/training/`、`features/planner/` 为**遗留代码**（旧定位残留，禁止使用/扩展，产品定位已排除训练/复习功能）
- PowerShell 终端中文乱码（仅显示问题）

## 9. 下一步计划（建议优先级）

1. **【高】修复 errorReason 500 字符上限**：放宽/截断校验，消除 choice-test.jpg 类整题失败（先加测试）
2. **【高】normalize 拆分编号答案字符串**：模型直接输出 "B D B..." 时拆进 studentAnswers 数组（先加测试）
3. **【高】git 提交基线**：把 Phase 5–9 全部 `??` 文件提交，避免状态丢失
4. **【中】扩充真实图片集**：向用户收集真实错题照片（≥20 张：数学10/日语5/其他5），重跑 `REAL_VISION_CAPABILITY_REPORT` 流程复测
5. **【中】清理遗留代码**：移除/标注 `features/training/`、`features/planner/`（旧定位残留）
6. **【低】清理调试日志**：`[VISION_DEBUG]`、`[QWEN_RAW_DEBUG]`、`[DEEPSEEK_RAW_OUTPUT]` 是否保留由产品决定
7. **【低】TD-4 根治**：统一包管理器（pnpm），消除 mixed lockfiles 风险

## 10. 关键约定（新 session 必读）

- 用户反复强调：**不修改业务代码/不优化 Prompt/不修改测试**（除非用户明确要求该任务）
- 已知修复勿重复（见第 7 节表）
- 六科统一硬约束、新字段 optional、不改 migration
- 每次真实 API 调用消耗额度，先确认必要性
- 报告/文档一律写入 `docs/`；临时文件 `._*` 用后即删
