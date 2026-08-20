# PHASE9.4_PDF_GENERATOR_REPORT —— A4 PDF 生成器

> 独立小阶段：把 paper snapshot 转换为可打印 A4 PDF。
> 未开发 UI / 试卷管理 / 训练 / 推荐 / 积分；未修改 wrong_questions、image_records、papers、paper_questions 表结构；未动 Vision / DeepSeek / Analysis / Benchmark / 训练模块。

---

## 1. 修改文件列表

| 文件 | 操作 | 说明 |
| --- | --- | --- |
| `src/features/paper/pdf/paperPdfGenerator.ts` | **新增** | PDF 生成模块（HTML 构建 + 图片 base64 + expo-print） |
| `src/features/paper/pdf/__tests__/paperPdfGenerator.test.ts` | **新增** | 16 项测试 |
| `src/database/repositories/PaperQuestionRepository.ts` | 修改 | `PaperQuestionSnapshot` 增可选 `formulaText`（JSON 内容扩展，非表结构，向后兼容） |
| `src/features/paper/paperGenerator.ts` | 修改 | snapshot 构建透传 `formulaText` |
| `package.json` | 修改 | 新增依赖 `expo-print ~57.0.1`（`npx expo install expo-print`） |
| `src/features/paper/__tests__/paperGenerator.test.ts` | 修改 | 加 `jest.mock('expo-sqlite')`（避免 jest 加载原生依赖链，测试逻辑不变） |

**未修改**：任何表结构（wrong_questions / image_records / papers / paper_questions）、Vision / DeepSeek / Analysis / Benchmark、训练模块、前端页面。

## 2. PDF 生成流程

```
Paper + paper_questions(snapshot)
   ↓
generatePaperPdf(input)
   ├─ 空试卷校验（0 题 → PaperPdfError，禁止生成）
   ├─ 图片转换：snapshot.image(file_path) → base64 data URI（缺失/失败 → null 跳过）
   ├─ buildPaperHtml()：A4 试卷 HTML（纯函数）
   └─ expo-print printToFileAsync({ html }) → { uri, numberOfPages }
   ↓
A4 PDF 文件（本地，返回 uri）
```

## 3. A4 实现方案

| 要求 | 实现 |
| --- | --- |
| 方案 | **expo-print HTML → PDF**（本地生成；服务端 pdfkit 明确不使用——本地 SQLite 架构，图片无需上传） |
| A4 尺寸 | `@page { size: A4; margin: 15mm; }` |
| 中文支持 | 字体栈 `'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', -apple-system, 'Segoe UI'`（系统字体，无乱码） |
| 页面结构 | 顶部：试卷标题 + 科目 + 姓名/班级/日期填写区；正文：第 N 题（题号连续）+ 题干 + 选项 + 图片 + 公式 + 解答空间；底部：固定页脚 |
| 分页规则 | 每题独立 `.question-block` + `page-break-inside: avoid`（防题目截断 / 图片切半 / 标题孤立） |
| 解答空间 | 选择题短空间（40px）/ 解答题长空间（70px） |
| 可选答案区 | `includeAnswer`（教师版在题后显示答案） |

**页码说明（记录限制）**：自动页码（每页数字）受 WebView 打印引擎对 `@page` margin boxes 的支持限制，当前以「题号连续 + 固定页脚（试卷名 + 总题数）」满足打印需求；精确页码可在后续手动分页引擎中实现。

## 4. 图片 / 公式处理

**图片**：
- 来源：`image_records.file_path`（相对路径）
- 转换：`filePathToDataUri()` → `File(Paths.document, path)` → `exists` 检查 → `base64()` → `data:<mime>;base64,...`（按扩展名推断 png/webp/gif/jpeg）
- 文件不存在 / 读取失败 → 返回 null，**跳过该题图片，不影响整张试卷**（单题隔离）

**公式**：
- `formulaText`（LaTeX 文本）以**普通文本**降级显示（`<div class="formula">公式：…</div>`），HTML 转义防破坏
- **未安装 KaTeX**（符合任务要求）

## 5. 测试结果

```
Server TSC: 0 errors
Client TSC: 0 errors
Jest:       55 suites / 791 tests / 0 failed（775 + 新增 16）
```

任务要求 10 项覆盖：
| # | 要求 | 结果 |
| --- | --- | --- |
| 1 | A4 配置正确 | ✅（@page size A4 + margin 15mm） |
| 2 | 中文内容存在 | ✅（字体栈 + 中文题干） |
| 3 | 标题生成 | ✅（试卷标题 + 科目 + 姓名/班级/日期） |
| 4 | 题号连续 | ✅（第1题/第2题，按 sortOrder） |
| 5 | 图片 base64 转换 | ✅（png→data:image/png;base64） |
| 6 | 图片缺失不崩溃 | ✅（exists=false / 读取失败 → null 跳过） |
| 7 | 空试卷失败 | ✅（PaperPdfError「空试卷」，printToFileAsync 不被调用） |
| 8 | 多页分页规则存在 | ✅（page-break-inside: avoid + 每题独立 block） |
| 9 | snapshot 读取正确 | ✅（题干/选项/答案 → HTML） |
| 10 | 公式降级文本 | ✅（LaTeX 普通文本，无 KaTeX） |
| 附加 | PDF 失败明确错误 / 单题图片失败不影响整卷 / HTML 转义 / 答案区 | ✅ |

## 6. 风险分析

| 风险 | 级别 | 说明 |
| --- | --- | --- |
| expo-print 原生依赖 | 低 | 需真机/Expo Go 验证；jest 测试以注入 printer mock 覆盖逻辑 |
| 自动页码限制 | 低 | 记录：当前固定页脚 + 题号；精确页码待手动分页引擎 |
| 图片体积 | 低 | 大图 base64 内联有内存压力；后续可压缩/限制（记录） |
| 公式渲染 | 低 | 当前文本降级；KaTeX 升级留待后续（任务明确不引入） |
| 依赖安装 | 低 | expo-print 经 `npx expo install` 安装（npm 通道），与既有 pnpm 布局混合（TD-4 加剧，记录） |
| snapshot formulaText 兼容 | 低 | 可选字段，旧快照（无 formulaText）正常（公式区不显示） |

## 7. 下一步建议

1. **Phase 9.5**：前端试卷创建流程接线（参数选择页调用 generatePaper → 预览 → generatePaperPdf → 保存/分享），复用 9.3/9.4 引擎
2. 试卷管理 UI（列表/详情/重新打印）
3. （可选）图片压缩、公式 KaTeX 升级、手动分页页码引擎
4. 锁文件统一（npm/pnpm 混合，TD-4）

---

*阶段结束。未进入 Phase 9.5，等待下一步指令。*
