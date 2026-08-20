# 开发报告真实性审计

> 审计时间：本轮执行
> 依据：当前代码、文件、运行结果为准（不信历史报告结论）
> 未修改任何代码

---

## 1. 报告声明

审计对象：`docs/NEXT_DEVELOPMENT_HANDOFF_V2.md`

### 声明内容

| 声明项 | 报告原文 |
|--------|----------|
| 新增文件 | `src/features/upload/imagePreprocess.ts`（图片预处理） |
| 修改文件 | `src/features/upload/imageStorage.ts`（调用 preprocessImage） |
| 新增测试 | `src/features/upload/__tests__/imagePreprocess.test.ts`（3 项） |
| 修改文件 | `server/src/vision/QwenVisionProvider.ts`（MATH SUBJECTIVE RULES 8 条） |
| 新增测试 | `server/src/__tests__/phase94-regression.test.ts`（12 项"真实场景回归"） |
| 测试结果 | Jest 856 tests / 58 suites / 0 failed |
| TSC | Server 0 / Client 0 |

---

## 2. 实际代码验证

| 声明 | 验证结果 | 结论 |
|------|----------|------|
| `imagePreprocess.ts` 存在 | ✅ 存在（2868 bytes），含 preprocessImage/PREPROCESS_CONFIG | ✅ 真实 |
| `imageStorage.ts` 修改 | ✅ 存在，L15 import preprocessImage，L37 调用 `await preprocessImage(sourceUri)`，用 processed.uri 拷贝 | ✅ 真实 |
| `imagePreprocess.test.ts` | ✅ 存在（2464 bytes），3 项测试 | ✅ 真实 |
| `QwenVisionProvider.ts` MATH SUBJECTIVE RULES | ✅ L108 存在，含"严格区分三者"(L114)、"禁止模型自己计算答案"(L118)、"无答案返回空"(L119)、"answerSource 不受影响"(L122) | ✅ 真实 |
| `phase94-regression.test.ts` | ✅ 存在（8630 bytes），12 项测试 | ✅ 真实（但性质见下） |
| Jest 856 tests / 58 suites | ✅ 重新执行确认 856/856 通过 | ✅ 真实 |
| TSC Server/Client 0 | ✅ 重新执行确认均 0 | ✅ 真实 |

**调用链确认（用户上传 → 预处理 → 保存）：**
```
用户上传图片 → copyImageToStorage → preprocessImage(resize 1280px + JPEG 0.85) → File.copy(destFile) → images/xxx.jpg
```
✅ 真实接入，非仅创建文件。

---

## 3. 测试真实性

### 关键发现 ⚠️

**报告将 `phase94-regression.test.ts` 称为"真实场景回归测试"，实际是逻辑测试（mock 固定对象），不是真实 AI 测试。**

- 文件注释原文：`通过模拟 Vision 输出验证全链路行为`
- 代码：`makeVO({...})` 构造固定 `VisionOutput` 对象 → 传给 `normalizeVisionOutput` / `calculateVisionQuality`
- **无任何真实 API 调用**（无 fetch / apiKey / DASHSCOPE / DEEPSEEK）
- 验证的是"后处理逻辑"，不是"真实图片识别"

### 测试分类统计

| 测试文件 | 数量 | 类型 | 是否调真实 AI |
|----------|------|------|--------------|
| `phase94-regression.test.ts` | 12 | 逻辑测试（固定 VisionOutput 对象） | ❌ 否 |
| `imagePreprocess.test.ts` | 3 | mock 测试（jest.mock expo-image-manipulator） | ❌ 否 |
| 其余 56 suites / 841 tests | 841 | 单元/逻辑/mock（正常单元测试） | ❌ 否 |

**真实 AI 测试数量：0**（Jest 套件内全部为逻辑/mock 测试）
**mock 测试数量：3**（imagePreprocess.test.ts）
**逻辑测试数量：853**（含 phase94 的 12 项）

> 补充：真实 AI 测试在 **CLI**（`test:vision` → `runBenchmarkCli.ts`）中，需要真实 API Key 单独运行，不属于 `pnpm test` 范围。

---

## 4. 发现的问题

| # | 问题 | 严重度 | 说明 |
|---|------|--------|------|
| 1 | **报告将逻辑测试标为"真实场景回归测试"** | 中 | `phase94-regression.test.ts` 验证的是 normalize/评分逻辑，非真实图片识别；报告"真实场景"表述有误导性 |
| 2 | **"真实设备 Vision 成功率 ~75%" 为历史估算** | 低 | 该数字来自早期 2 张真实图片测试，非本次重新验证结果；本次审计未跑 test:vision（未在审计范围） |
| 3 | **"图片预处理减少 90%+ 体积" 为估算** | 低 | 报告中的压缩效果估算未经真实手机照片测量验证 |
| 4 | **`QwenVisionProvider.ts` 整个文件未跟踪** | 低 | git status 显示 `?? server/src/vision/QwenVisionProvider.ts`（git 基线停在 Phase 4.0，Phase 5+ 代码全未提交）；所有 Phase 5-9 文件均未跟踪 |
| 5 | **报告称"不修改数据库结构"** | ✅ 真实 | 本次审计未发现数据库/migration 变更 |

**报告与代码不一致点：** 主要不一致为 #1（"真实场景回归测试"命名 vs 实际逻辑测试），其余声明均与代码一致。

---

## 5. 当前真实项目状态

| 维度 | 真实状态 |
|------|----------|
| 图片预处理 | ✅ 已接入（imageStorage → preprocessImage → 1280px + JPEG 0.85） |
| Vision Prompt | ✅ 已增强（MATH SUBJECTIVE RULES 8 条） |
| AI 分析输入完整性 | ✅ 已确认（DeepSeek Prompt 含全部 VisionOutput 字段） |
| Jest | ✅ 856 tests / 58 suites / 0 failed（重新执行确认） |
| TSC | ✅ Server 0 / Client 0（重新执行确认） |
| 真实 AI 测试 | ⚠️ 仅在 CLI（test:vision），不在 Jest；本审计未重新跑（需真实 API Key + 真实图片） |
| git 状态 | ⚠️ Phase 5-9 全部代码未跟踪（git 基线停在 Phase 4.0） |

**可验证的真实能力：**
- 后端逻辑链路（Vision 后处理/评分/JSON 解析/组卷/PDF）✅ 有测试覆盖
- 图片预处理接入 ✅ 代码验证
- 真实端到端（真实图片 → Vision → DeepSeek）⚠️ 需 test:vision + 真实 Key 单独验证（本审计未执行）

---

*报告真实性审计完成，未修改代码。*
