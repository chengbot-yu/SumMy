# PROJECT_DIRECTION_REPORT —— 产品方向调整

> 产品定位重新定义：**「AI错题整理 + AI自动组卷 + A4打印试卷生成工具」**
> 不再扩展为"AI学习平台"。本次为方向调整与用户侧功能清理，未新增功能。

---

## 1. 当前真实功能列表

### 核心流程（保留并强化）
```
用户 → 拍照上传错题 → AI Vision识别 → AI整理题目 → AI分析错因
     → 保存错题 → 选择错题 → AI自动生成试卷 → A4排版 → 下载PDF → 打印
```

| 环节 | 现状 |
| --- | --- |
| 拍照/相册上传 | ✅ expo-camera / image-picker + 权限 + 图片存储（Upload tab） |
| AI Vision 识别 | ✅ Qwen/Gemini 双 Provider + Consensus 仲裁 + 质量评分 + 人工复核 |
| AI 整理题目 | ✅ normalize（多题答案解析/防污染）+ mathRecognition（大题防误判）+ studentAnswerGuard |
| AI 分析错因 | ✅ DeepSeek Analysis（v1/v2 Prompt + errorEvidence 质量 + 三层错因分类） |
| 保存错题 | ✅ SQLite wrong_questions + Vision 结果 + 收藏 + 知识画像更新（内部） |
| 错题管理 | ✅ 科目分类列表 / 详情 / 编辑标题 / 图片查看 / AI 重新分析 |
| 试卷 | 🚧 占位页（ExamsScreen：创建试卷 / 我的试卷 / 答题记录），组卷与 PDF 待开发（P0） |

### 用户可见界面（调整后）
- **Tab**：首页 / 错题 / 上传 / 试卷 / 我的（原 6 Tab → 5 Tab，移除"学习"）
- **首页**：产品定位文案 + 使用流程 + 快速上传入口（原"今日复习"空状态已移除）
- **错题**：科目列表 → 科目错题 → 错题详情（含 AI 分析展示）
- **上传**：拍照/相册 → AI 分析 → 人工确认（需要时）→ 保存
- **试卷**：占位（Phase 8 起规划组卷系统）
- **我的**：API 设置 / 版本信息（无画像展示）

## 2. 已删除功能列表（用户侧）

| 删除项 | 处理 | 文件 |
| --- | --- | --- |
| 今日复习模块（首页空状态"还没有需要复习的错题"） | 删除，首页改写为产品流程引导 | `src/screens/HomeScreen.tsx` |
| "学习" Tab 入口（今日训练） | 删除导航入口（6 Tab → 5 Tab） | `src/navigation/RootNavigator.tsx` |
| 今日训练主页面 | 删除 | `src/features/training/ui/TodayTrainingScreen.tsx` |
| 训练任务详情弹窗 | 删除（仅被今日训练页引用） | `src/features/training/ui/TaskDetailModal.tsx` |
| 训练进度条组件 | 删除（无任何引用） | `src/features/training/ui/TrainingProgress.tsx` |
| 训练答题页面 | 删除 | `src/features/training/question/QuestionScreen.tsx` |
| 学习 Tab 导航栈 | 删除 | `src/navigation/TrainingStack.tsx` |

**共删除 6 个文件**（5 个页面/组件 + 1 个导航栈），用户侧不再暴露：今日复习、今日训练、训练任务、训练答题、学习计划入口。

## 3. 保留功能列表（含"保留但隐藏"）

### 核心保留（不破坏）
- Vision 全流程（Provider/Consensus/Quality/Review/Benchmark）
- DeepSeek 分析（analysis/cache/errorClassification/errorEvidence 质量）
- 错题保存与数据库（wrong_questions / vision_result / favorite / knowledge_profile / training_attempts 迁移全部保留，结构未动）
- 错题管理 UI（Mistakes/SubjectMistakes/MistakeDetail/ImageViewer/EditTitle）
- 上传流程（Upload + VisionReview 人工确认）
- 试卷页（ExamsScreen 占位，核心方向）
- 知识画像逻辑（knowledgeExtractor/masteryCalculator/profileService）——**保留给 AI 分析内部使用**，不在首页展示（首页已无画像）

### 保留但用户侧不可达（被既有测试引用，删除会破坏"已完成测试"）
| 模块 | 保留原因 |
| --- | --- |
| `trainingService` / `recommendationEngine` / `trainingTypes` / `trainingConstants` / `QuestionService` / `answerTypes` | 被 training-service / recommendation-engine / question-service 测试引用 |
| `trainingUi.ts`（任务类型常量） / `SubjectTrainingGroup.tsx`（导出 taskKey） / `TrainingTaskCard.tsx`（依赖链） | 被 training-ui 测试引用 |
| `plannerService` / `plannerEngine` / `plannerTypes` / `plannerConstants` | 被 planner-service / planner-engine 测试引用（无 UI，用户侧本就不可达） |
| `TrainingAttemptRepository` / 迁移 `005_training_attempts` | 数据库层，不破坏数据库结构；被 training-attempt 测试引用 |

> 说明：以上模块为"隐藏"而非"删除"——符合"删除或隐藏非核心功能"与"不破坏已完成测试"约束；未来如需复用错题数据生成组卷（如按知识点/难度抽取），推荐引擎与画像逻辑可作为内部数据源。

## 4. 下一阶段开发计划

> 所有功能围绕"生成一张可以直接打印的考试卷"设计。

### P0 —— AI 组卷 + A4 PDF 生成 + 打印优化（核心）
- **AI 组卷系统**
  - 用户选择：科目 / 题量 / 难度 / 知识点范围
  - 从已保存错题（含 AI 整理结果）中抽取题目；AI 生成：试卷标题、连续题号、题目、选项（选择题）、解答空间、答案区域
- **A4 打印排版**
  - A4 尺寸、页边距合理、标题区、姓名/班级/日期填写区、题号连续、图片清晰、数学公式正常显示
  - 自动分页 + 防止题目被分页截断
- **PDF 输出**：生成可直接打印的 PDF 文件（下载/分享）

### P1 —— 错题筛选 + 试卷管理
- 错题筛选：分类筛选（科目/难度/知识点）、多选、批量加入试卷
- 试卷管理：创建试卷 / 我的试卷（仅管理打印过的试卷，不设计为训练系统）

### P2 —— 答题记录
- 打印后答题记录（简单记录，不扩展为训练闭环）

### 明确不做（停止）
- ❌ 今日复习 / 今日训练 / 自适应训练闭环
- ❌ 积分 / 等级 / 连续学习
- ❌ 学习平台化功能
- ❌ 复杂知识画像的用户侧展示

## 附：本次改动清单

| 文件 | 操作 |
| --- | --- |
| `src/navigation/RootNavigator.tsx` | 修改：移除 Training Tab 与相关类型/图标 |
| `src/screens/HomeScreen.tsx` | 修改：移除今日复习模块，改为产品流程引导 |
| `src/navigation/TrainingStack.tsx` | 删除 |
| `src/features/training/ui/TodayTrainingScreen.tsx` | 删除 |
| `src/features/training/ui/TaskDetailModal.tsx` | 删除 |
| `src/features/training/ui/TrainingProgress.tsx` | 删除 |
| `src/features/training/question/QuestionScreen.tsx` | 删除 |

**验证**：Server TSC 0 errors / Client TSC 0 errors / Jest 51 suites 735 tests 全 PASS（测试数量未减少，未修改任何测试；Vision/DeepSeek/保存/数据库流程零改动）。

---

*产品方向调整完成。下一阶段聚焦 P0：AI 组卷 + A4 PDF 打印。*
