# PHASE9.3_PAPER_GENERATOR_REPORT —— 规则组卷引擎

> 独立小阶段：实现核心组卷逻辑（Rule Based Paper Generator）。
> 未开发 UI / PDF / AI 生成题目，未增加训练/推荐/排行榜/积分等无关功能。

---

## 1. 修改文件列表

| 文件 | 操作 | 说明 |
| --- | --- | --- |
| `src/features/paper/paperGenerator.ts` | **新增** | 规则组卷引擎（筛选/去重/排序/snapshot/事务写入） |
| `src/features/paper/__tests__/paperGenerator.test.ts` | **新增** | 13 项测试 |

**架构说明（记录偏差）**：任务指定路径 `server/src/features/paper/paperGenerator.ts`，但 `papers`/`paper_questions` 数据库位于**客户端本地 SQLite**（Phase 9.1/9.2 建于 `src/database/`），服务端无访问本地数据库能力，"获取候选错题/写入 paper_questions"只能在数据所在层执行。因此实现于客户端 `src/features/paper/paperGenerator.ts`（使用 Phase 9.2 Repository），功能范围与任务一致。若坚持服务端，需先设计错题数据同步上传架构（本阶段不做，记录）。

**未修改**：wrong_questions / image_records 结构、Vision / DeepSeek / Analysis / Benchmark、训练相关代码、前端代码、既有 Repository。

## 2. 组卷数据流

```
GeneratePaperInput { subject, questionCount, difficulty?, knowledgePoints?, questionIds?, sortMode? }
   ↓
① questionIds 优先：listRawByIds(questionIds)
      ↓ 科目隔离 / 难度 / 知识点 / 素材可用 / 去重 过滤
② 候选补充：listRawBySubject(subject, difficulty 区间)
      ↓ 同过滤（不足 questionCount 时）
③ 排序：recent（created_at 倒序）/ difficulty（升序）/ random（洗牌）
      ↓
④ 数量截断：slice(0, questionCount)
      ↓
⑤ snapshot 构建：extractQuestionMaterial(row, imageRepo.listByQuestion→file_path)
      ↓
⑥ 事务写入：PaperRepository.createPaper（config 参数 + 标题"X科错题卷"）
             + PaperQuestionRepository.addQuestions（快照 + 题号）
      ↓ 失败 → 回滚（无半成品）
⑦ 返回 { paper, questions, selectedCount, requestedCount }
```

## 3. 筛选规则

| 规则 | 实现 |
| --- | --- |
| 科目隔离 | questionIds 中跨科题剔除（row.subject_id !== subject → 跳过）；候选查询本身按科目隔离 |
| questionIds 优先 | 指定题先经 listRawByIds 收集并**保证入选**；不足时从候选补充（不因排序被挤出） |
| 难度过滤 | easy <0.4 / medium 0.4-0.7 / hard ≥0.7（difficulty 列 0-1）；未指定不过滤 |
| 知识点过滤 | 素材 knowledgePoints 与请求知识点任一互相包含即匹配；未指定不过滤 |
| 数量控制 | 最多 questionCount；不足返回实际数量，不强造题 |
| 去重 | Set<wrongQuestionId>，同一题不重复进卷 |
| 排序 | recent（默认）/ difficulty / random（Fisher-Yates）；无 AI 排序 |

## 4. 错误处理

| 场景 | 行为 |
| --- | --- |
| 非法科目 / questionCount 非正整数 | PaperGenerationError（明确信息） |
| 无符合条件候选 | PaperGenerationError「无符合条件候选：科目 X 没有可用错题」 |
| 候选不足 | 返回实际数量（不报错） |
| JSON 异常题（vision_result 非法且无回退文本） | 跳过该题（素材不可用判定） |
| 数据库写入失败 | withTransactionAsync 事务回滚，reject「生成试卷失败（已回滚，未产生半成品）」 |

## 5. 测试结果

```
Server TSC: 0 errors
Client TSC: 0 errors
Jest:       54 suites / 775 tests / 0 failed（762 + 新增 13）
```

任务要求 10 项覆盖：
| # | 要求 | 结果 |
| --- | --- | --- |
| 1 | 数学组卷不会混入其他科目 | ✅（questionIds 含语文题被剔除） |
| 2 | questionIds 优先 | ✅（指定题保证入选 + 补充 + 去重） |
| 3 | 数量限制 | ✅（questionCount=2 → 最多 2 题） |
| 4 | 难度筛选 | ✅（easy 只保留 <0.4） |
| 5 | 最近排序 | ✅（recent：最新在前） |
| 6 | random 排序存在 | ✅（可运行、集合完整） |
| 7 | JSON 异常题跳过 | ✅（非法 vision_result 不入卷） |
| 8 | 空候选处理 | ✅（无候选明确错误；候选不足返回实际数量） |
| 9 | snapshot 正确保存 | ✅（题干/选项/图片/答案/知识点/难度） |
| 10 | 创建失败回滚 | ✅（写入异常 → reject 且无半成品） |
| 附加 | 非法科目 / questionCount / 标题与 config / 去重 | ✅ |

## 6. 风险分析

| 风险 | 级别 | 说明 |
| --- | --- | --- |
| 路径偏差（客户端 vs 服务端） | 中 | 记录：数据在客户端本地 SQLite，引擎置于数据层；若需服务端化需先做数据同步架构 |
| 素材可用性 | 低 | 缺 vision_result 的旧题回退 extracted_text；完全无内容题跳过（不 crash） |
| 随机排序可测性 | 低 | random 模式断言集合完整性而非顺序（顺序随机属预期） |
| 事务原子性 | 低 | withTransactionAsync 保证失败回滚；mock 测试覆盖 |
| 大批量 questionIds | 低 | listRawByIds 已去重 + IN 查询；超大列表由调用方分页控制 |

## 7. 明确下一步建议

1. **Phase 9.4**：A4 PDF 渲染（expo-print 接入 + HTML 模板：标题区/姓名班级日期/题号/解答空间/答案区/图片/分页防截断/公式降级）——组卷引擎的 snapshot 输出已可直接供模板使用
2. 随后：前端试卷创建参数页 + 试卷列表/详情（复用 generatePaper 输入结构）
3. （可选）errorType 持久化 → 组卷按错因筛选
4. 服务端化组卷（若未来需要多端共享）——需先设计数据同步

---

*阶段结束。未进入 Phase 9.4，等待下一步指令。*
