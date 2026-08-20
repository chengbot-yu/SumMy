# PHASE9.0_AUDIT_REPORT —— AI 组卷系统开发前审计

> 只读审计。未修改代码/数据库/迁移，未添加功能，未安装依赖。
> 产品定位：AI错题整理 + AI自动组卷 + A4打印试卷生成工具（非学习平台）。

---

## 1. 当前状态

| 维度 | 状态 |
| --- | --- |
| 产品方向 | 已调整（移除训练/复习/学习计划 UI；5 Tab） |
| 核心链路 | 上传 → Vision（Consensus/Review）→ DeepSeek 分析 → 错题保存 ✅ 完整 |
| 数据库 | DB_VERSION=5，6 张表（subjects/wrong_questions/image_records/app_settings/knowledge_profile/training_attempts） |
| 组卷相关 | 无 papers/paper_questions 表、无组卷引擎、无 PDF、Exams 页为占位 |
| 测试 | 双端 TSC 0 errors；Jest 51 suites / 735 tests 全 PASS |

## 2. 已具备能力（组卷可直接复用）

| 能力 | 位置 | 说明 |
| --- | --- | --- |
| 错题数据（题干/选项/答案/知识点/难度） | `wrong_questions`（vision_result/analysis_result JSON + 独立列） | 组卷素材源（详见 DATABASE_PHASE9_CHECK.md） |
| 图片 | `image_records` + expo-file-system（SDK 57 File/Paths） | 图片题素材；base64 读取可用 |
| 图片上传/Vision 识别/人工确认/DeepSeek 分析 | 现有全链路 | 新错题持续入池 |
| 科目隔离查询 | `WrongQuestionRepository.listBySubject` / `getSubjectCounts` | 基础筛选 |
| 知识点画像 | `knowledge_profile` + `listWeakPoints` | 可选：按弱项知识点组卷 |
| 六科统一 | subjects 表 + core/subjects.ts | 组卷科目约束 |

## 3. 缺失能力（Phase 9 需新增，本阶段不实现）

### 后端（客户端本地层）
| 缺失 | 说明 |
| --- | --- |
| `papers` / `paper_questions` 表 | 迁移 006：试卷元数据 + 题目快照（含快照 JSON 防错题修改影响试卷） |
| 组卷候选查询 | WrongQuestionRepository 仅支持按科+分页（返回精简记录）；需新增：按 难度区间/知识点（JSON 匹配）/题型（vision_result 解析）+ 批量原始行 |
| 全量/按时间查询 | 现有无全量 list、无时间筛选参数（仅 created_at DESC 排序） |
| 素材解析器（Service） | 现 JSON 解析分散在 core/analysisText、visionQuestionCount、profile/knowledgeExtractor、MistakeDetailScreen 内联；需统一"错题 → 组卷素材快照"提取（容错旧数据/多题） |
| 组卷引擎（Service） | 筛选 → 素材快照 → 排序/题号 → Paper 对象 |
| 试卷 Repository | PaperRepository（papers/paper_questions CRUD） |
| PDF 渲染 | expo-print HTML→PDF（见 §5） |
| 试卷标题 AI 辅助（可选） | 复用 DeepSeek（现有 client），失败降级本地模板 |

### 前端
| 缺失 | 说明 |
| --- | --- |
| 组卷参数页（科目/题量/难度/知识点） | 新建 ExamCreateScreen |
| 试卷列表/详情页 | 新建（Exams tab 内建 Stack） |
| 错题多选/批量加入 | SubjectMistakesScreen 增加多选模式 |

### 建议新增文件清单（Phase 9.1，仅列不写）
- `src/database/migrations/006_papers.ts`
- `src/database/types.ts`（增 PaperRow / PaperQuestionRow）
- `src/database/repositories/PaperRepository.ts`
- `src/features/exam/paperMaterialExtractor.ts`（素材解析）
- `src/features/exam/paperService.ts`（组卷引擎）
- `src/features/exam/paperPdf.ts`（HTML 模板 + expo-print）
- `src/navigation/ExamsStack.tsx`（Exams tab 栈）
- `src/screens/exam/ExamCreateScreen.tsx` / `PaperListScreen.tsx` / `PaperDetailScreen.tsx`
- `src/database/repositories/WrongQuestionRepository.ts`（**修改**：增组卷候选查询）

## 4. 前端审计（Exams 页面）

| 检查项 | 现状 |
| --- | --- |
| 是否为空页面 | 否——占位页（"创建试卷/我的试卷/答题记录"三个占位块 + 文案"组卷系统在 Phase 8 接入"） |
| 是否已有导航 | 否——ExamsScreen 直接作为 RootNavigator 的 Tab 组件（无 Stack、无路由参数） |
| 是否已有路由 | RootTabParamList 含 `Exams: undefined`（仅此） |

**创建试卷入口建议位置**：
- 主入口：ExamsScreen（现"创建试卷"占位）→ 组卷参数页
- 辅助入口：SubjectMistakesScreen 多选错题 → "加入试卷"（跳转 Exams 或创建草稿）
- 导航：Exams tab 内新建 `ExamsStack`（参考 MistakeStack 模式）：PaperList（我的试卷）→ ExamCreate（参数）→ PaperPreview（预览/保存/打印）→ PaperDetail

## 5. PDF 方案确认（expo-print HTML → PDF）

| 检查项 | 现状 | 结论 |
| --- | --- | --- |
| React Native 环境 | Expo 57 / react-native 0.86.2 | ✅ expo-print 为官方稳定模块（SDK 42+），兼容 |
| Expo 版本 | expo ~57.0.14 | ✅ 对应版本可 `npx expo install expo-print`（本阶段不安装） |
| 图片读取 | expo-file-system 已安装（SDK 57 新 API File/Directory/Paths；ImageRecordRepository 已在用） | ✅ file_path → base64（readAsStringAsync）→ HTML img data URI |
| 中文字体 | expo-print 经系统 WebView/原生渲染，使用系统字体 | ✅ 中文正常，无需嵌入字体 |
| A4 | `printToFileAsync` + HTML `@page { size: A4; margin }` | ✅ |
| 数学公式 | 公式源为 `formulaText`（LaTeX 文本） | ⚠️ 需 KaTeX（打包 katex css/js）或 MVP 文本/图片降级 |
| 分页防截断 | CSS `page-break-inside: avoid` 于每题容器 | ✅ |
| 分享/打印 | expo-sharing（未安装，可选）或系统打印 | ⚠️ 依赖新增 |

**结论：适合**。expo-print HTML→PDF 与本项目（本地优先、图片本地、中文为主、A4 试卷）匹配。注意：公式渲染为唯一 ⚠️ 项（先降级后增强）。

## 6. 风险列表

| # | 风险 | 级别 |
| --- | --- | --- |
| R1 | vision_result JSON 嵌套提取（旧数据缺失/多题模式 questions[]） | 中 |
| R2 | 素材解析器需统一单题/多题/旧数据三种形态 | 中 |
| R3 | errorType 未持久化（按错因筛选需重算） | 低 |
| R4 | 图片 base64 大图内存（PDF 渲染） | 低 |
| R5 | 公式渲染（KaTeX 依赖/降级） | 低 |
| R6 | 快照一致性（paper_questions.snapshot 必须存素材快照） | 低 |
| R7 | 既有低风险记录（锁文件混合、client.ts as any、隐藏 training/planner 模块） | 低 |

## 7. Phase 9.1 需要做什么（建议顺序，未执行）

1. **迁移 006**：papers / paper_questions（快照 JSON）+ 索引 + DB_VERSION 5→6
2. **WrongQuestionRepository 扩展**：组卷候选查询（科目 + 难度区间 + 知识点匹配 + 批量原始行）
3. **素材解析器**：vision_result/analysis_result → 快照对象（容错 R1/R2）
4. **组卷引擎**：筛选 → 快照 → 排序/题号 → Paper 对象（本地规则 + DeepSeek 标题辅助可选）
5. **PDF 渲染**：expo-print 接入 + A4 HTML 模板（标题区/姓名班级日期/题号/解答空间/答案区/图片/分页防截断/公式降级）
6. **前端**：ExamsStack + 参数页 + 试卷列表/详情 + 错题多选
7. **测试**：组卷引擎/素材解析/PDF 模板/Repository（保持现有 735 测试不破坏）

## 8. 不应该做什么

- ❌ 不增加学习平台功能（今日训练/自适应/学习任务/积分/课程）
- ❌ 不新增训练相关表（training_attempts 已有，保留不动）
- ❌ 不 AI 编造题目（试卷题目必须来自真实错题）
- ❌ 不引入服务端 PDF（违背本地优先，中文字体/图片上传成本高）
- ❌ 本阶段不写代码/迁移/依赖

---

*审计结束。等待下一步指令。*
