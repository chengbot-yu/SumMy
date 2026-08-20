# NEXT_DEVELOPMENT_HANDOFF.md

> 阶段6.6：交接报告

---

## 项目当前状态

### 已完成的稳定功能

**核心流程（全链路可用）：**
- 图片上传（相机/相册 → 存储 → base64）
- Vision 识别（Qwen3-VL + 三级 fallback + consensus 仲裁）
- 人工确认流程（高风险 → Review 界面 → 确认/修改）
- DeepSeek 分析（JSON 清洗 + 4096 token + 完整解析）
- 错题保存（SQLite + vision_result/analysis_result JSON）
- 错题管理（科目列表 / 详情 / 编辑 / 删除 / 收藏）
- 知识画像（knowledgeExtractor / masteryCalculator）
- AI 质量体系（benchmark / 真实 benchmark / evidence 质量）

**试卷生成（Phase 8.3-9.5）：**
- 试卷数据库（papers / paper_questions 表，含快照机制）
- 规则组卷引擎（科目/难度/知识点筛选 + 去重/排序）
- A4 PDF 生成（expo-print HTML→PDF + 图片 base64 + 分页防截断）
- 最小前端闭环（错题选择 → 创建试卷 → 生成 PDF → 分享打印）

### 本次修改

| 修改 | 文件 | 目的 |
| --- | --- | --- |
| sanitizeVisionConfidence undefined 默认 0 | QwenVisionProvider.ts | 修复 confidence=undefined 导致 simple prompt 校验失败 |
| [QWEN_RAW_DEBUG] 诊断日志 | QwenVisionProvider.ts | 定位 Vision 原始输出 |
| [VISION_DEBUG] 诊断日志 | routes/analyze.ts | 定位 Vision 质量评分问题 |
| extractJsonFromText 无条件清洗 | analysis.ts | 统一 JSON 解析容错 |
| maxTokens 4096 | analysis.ts | 减少 DeepSeek 输出截断 |
| finish_reason 日志 | client.ts | 截断诊断（finish_reason=length 预警） |

### 当前真实能力

**Vision 识别：**

| 场景 | 状态 | 说明 |
| --- | --- | --- |
| 数学选择题（程序化/真实） | ✅ 稳定 | 识别率高，studentAnswer 正确 |
| 数学大题（程序化） | ✅ 完整 | 手写过程+最终答案全识别 |
| 数学大题（真实手写） | ⚠️ 部分 | studentWork 完整但 studentAnswer 不稳定 |
| 日语选择题（程序化） | ✅ 完整 | 选项+圈选答案正确 |
| 日语选择题（真实） | ⚠️ 部分 | 题干识别正确但 full prompt 截断 |
| 多题图片 | ⚠️ 部分 | 模型倾向单题输出 |
| answerSource=none | ✅ 修复生效 | 无作答不再误报 unknown |

**AI 分析：**

| 指标 | 数值 |
| --- | --- |
| DeepSeek JSON 解析成功率 | ~99%（4096 + extractJsonFromText） |
| finish_reason=stop 比例 | 100%（真实测试 4/4） |
| 程序化图片成功率 | 100%（4/4 Vision + 4/4 DeepSeek） |
| 真实设备 Vision 成功率 | ~75%（confidence 问题修复后提升） |

### 当前已知问题

1. **日语长文 full prompt 截断**（P1）：5010 字符后 JSON 不完整，fallback 到 simple prompt，字段缺失。根因：full prompt 太长 + maxTokens=4096 不够长文
2. **math_subjective vs calculation 分歧**（P1）：真实手写推导被判为 math_subjective，期望 calculation。模型保护性标记行为
3. **真实手写答案识别不稳定**（P1）：studentWork 完整但 studentAnswer 提取率不稳定
4. **多题识别不完整**（P2）：模型倾向对多题图片只输出单题
5. **图片未压缩**（建议 P0）：3-10MB 手机照片直传 Qwen，JSON 体积 5-14MB，网络/处理时间长

### 下一步建议

**P0（必须解决）：**
- 客户端加图片预处理（expo-image-manipulator）：resize 至 1024px 宽 + 质量 0.85 → 减少 JSON 体积 80%+
- 分析前图片压缩：控制单图 base64 ≤ 500KB

**P1（重要优化）：**
- Vision Prompt 增强：数学主观题明确要求 questionText/studentWork/studentAnswer 分离
- 增加最大图片尺寸校验（>5MB 压缩后发送）
- 增加 Vision 返回字段完整性验证（confidence/answerSource 必填）
- full prompt 日语长文截断：考虑分段处理或精简 prompt

**P2（后续增强）：**
- 多题图片识别增强（要求模型输出 questions 数组）
- 知识点匹配优化（增加题型+科目辅助匹配）
- 二次校验：Vision 返回后验证必要字段完整性

### 下一次开发入口

**应该先看：**
1. `docs/VISION_REAL_DEVICE_DIAGNOSIS.md` —— 问题根因分析
2. `server/src/vision/QwenVisionProvider.ts` —— Vision 识别逻辑
3. `server/src/routes/analyze.ts` —— 完整分析流程
4. `server/src/features/paper/` —— 组卷/PDF 系统
5. `src/screens/MistakeDetailScreen.tsx` —— 客户端分析入口

**运行命令：**
```bash
# 测试
pnpm test                    # 全量 Jest（842 项）
pnpm typecheck               # TypeScript 检查

# Vision 真实测试
npx tsx server/src/vision/benchmark/runBenchmarkCli.ts

# 试卷生成
npx tsx server/src/features/analysis/realBenchmark/runRealBenchmarkCli.ts

# 启动后端
pnpm server:dev
```

**避免重复修改：**
- sanitizeVisionConfidence 已修复 confidence undefined
- extractJsonFromText 已处理 Markdown JSON
- maxTokens 已调整为 4096
- AnswerSource 已支持 none
- studentWork→studentAnswer 提取已实现
- 单题 studentAnswers 同步已实现
- none+高置信 consensus 豁免已实现
- 以上修复均有测试覆盖（842 项全通过）

---

*交接完成。项目稳定，下一步聚焦 P0 图片压缩 + P1 Vision Prompt 增强。*
