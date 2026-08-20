# PHASE9.5_FRONTEND_FLOW_REPORT —— 最小前端闭环接入

> 独立小阶段：让用户可实际使用「错题列表 → 选择错题 → 创建试卷 → 生成 PDF → 打开/分享打印」。
> 未开发训练/学习计划/推荐/积分/排行榜/AI 出题/复杂试卷管理；未修改数据库结构与 Vision/DeepSeek/Analysis/Benchmark；未做 UI 视觉优化（后续阶段）。

---

## 1. 修改文件列表

| 文件 | 操作 | 说明 |
| --- | --- | --- |
| `src/features/paper/paperFlow.ts` | **新增** | 流程编排：createPaperAndPdf（串联 9.3 组卷 + 9.4 PDF）+ 选择工具（toggleQuestionSelection）+ 题量校验 |
| `src/features/paper/ui/PaperCreateModal.tsx` | **新增** | 创建试卷弹窗（科目/题量/排序 → 生成 → 打开/分享 PDF） |
| `src/features/paper/__tests__/paperFlow.test.ts` | **新增** | 13 项测试 |
| `src/screens/SubjectMistakesScreen.tsx` | 修改 | 增加选择模式（勾选多题）+ 底部"创建试卷"栏 + 弹窗接入；原列表/删除/详情功能不变 |
| `package.json` | 修改 | 新增依赖 `expo-sharing ~57.0.13`（分享 PDF 必需，`npx expo install`） |

**未修改**：数据库结构、papers/paper_questions/wrong_questions/image_records、Vision/DeepSeek/Analysis/Benchmark、Tab 导航（仍 5 Tab，Exams tab 保留未重设计）。

## 2. 用户流程

```
错题 Tab → 某科错题列表
   → 点「选择」进入选择模式
   → 勾选多个错题（checkbox，可取消）
   → 底部「创建试卷 (N)」
   → 弹窗：题量 + 排序方式（最近错误/按难度/随机，默认最近）
   → 生成 → 成功提示（打开 PDF / 分享 PDF）
```

**结果处理**：
- 成功：Alert「生成成功，共 N 题」→ 打开 PDF（Linking）/ 分享 PDF（expo-sharing）/ 完成
- 失败：Alert 明确错误（「请先选择错题」「无符合条件候选：科目 X 没有可用错题」「PDF 生成失败…」「题量不能超过 50」等）

## 3. 数据流

```
selectedQuestionIds（勾选）+ subject（当前科）+ questionCount + sortMode
   ↓
paperFlow.createPaperAndPdf
   ├─ 空选择校验（[] → 明确错误，不继续）
   ├─ generatePaper({ subject, questionCount, questionIds, sortMode })  ← 9.3 引擎
   │    → Paper + paper_questions(snapshot)
   ├─ generatePaperPdf({ title, subjectName, questions: snapshot[] })   ← 9.4 引擎
   │    → A4 PDF（本地 uri）
   └─ 返回 { paper, pdf }
   ↓
UI：成功 → 打开/分享（expo-sharing）／失败 → 明确错误
```

## 4. 测试结果

```
Server TSC: 0 errors
Client TSC: 0 errors
Jest:       56 suites / 804 tests / 0 failed（791 + 新增 13）
```

任务要求 7 项覆盖：
| # | 要求 | 结果 |
| --- | --- | --- |
| 1 | 选择错题流程 | ✅（toggleQuestionSelection：加入/移除/累加） |
| 2 | 参数传递正确 | ✅（subject/questionCount/questionIds/sortMode 透传，默认 recent） |
| 3 | 调用 paperGenerator | ✅（generator 被调用一次且参数正确） |
| 4 | PDF 调用成功 | ✅（pdfGenerator 收到 generator 的 questions snapshot；uri 返回） |
| 5 | 空选择提示 | ✅（未选错题 → 「请先选择错题」，不调用 generator） |
| 6 | 生成失败提示 | ✅（组卷失败 / PDF 失败 → 明确错误传播） |
| 7 | 旧错题页面正常 | ✅（SubjectMistakesScreen 模块正常加载；原列表/删除/详情逻辑未改动） |
| 附加 | 题量校验（0/负数/非整数/超50） | ✅ |

## 5. 风险分析

| 风险 | 级别 | 说明 |
| --- | --- | --- |
| expo-sharing / expo-print 原生模块 | 低 | 需真机/Expo Go 验证实际分享与打印；jest 以注入/mock 覆盖逻辑 |
| 打开 PDF（Linking file://） | 低 | 部分平台无查看器时提示改用分享；已做失败兜底 |
| 选择模式状态 | 低 | 纯函数 toggleQuestionSelection + 退出模式清空选择，测试覆盖 |
| 科目固定当前科 | 低 | 最小闭环按科进入（符合 9.3 科目隔离）；跨科组卷为后续增强 |
| 试卷管理未接（Exams 占位） | 低 | 任务明确不开发复杂试卷管理；生成后即刻分享，Exams 页保留后续 |

## 6. 下一步建议

1. **Phase 9.6**（可选）：Exams 页接通「我的试卷」简单列表（仅查看最近生成 + 重新分享，不复杂化）——当前 PDF 仅存临时缓存，生成即分享
2. 真机验证：expo-print A4 输出 / 中文 / 图片 / 分享链路（记录为待验证项）
3. （可选）跨科目组卷、错题筛选（知识点/难度）UI、图片压缩
4. 锁文件统一（npm/pnpm 混合，TD-4）

---

*阶段结束。未进入 Phase 9.6，等待下一步指令。*
