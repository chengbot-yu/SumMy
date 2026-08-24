# SumMy AI Provider System Audit Report

## 1. 当前架构

- 用户选择保存在本地 SQLite：`ai_selected_provider_id` / `ai_selected_model`
- Provider 列表保存在服务端：`server/data/aiProviders.json`
- Provider 配置通过：
  - `GET /api/ai/providers`
  - `POST /api/ai/providers`
  - `PUT /api/ai/providers/:id`
  - `DELETE /api/ai/providers/:id`
  - `POST /api/ai/providers/fetch-models`
- AI 连接测试通过 `/api/ai/test`，已支持 `providerId`

## 2. 风险点

1. **Vision 调用可能绕过用户配置**
   - `/api/ai/analyze` 仍使用默认 `createPrimaryVisionProvider()` / `createSecondaryVisionProvider()`，未使用当前选中 Provider。
   - 风险：用户配置中转站模型后，图片分析仍走默认 Qwen / Gemini。
2. **模型能力检测缺失**
   - 没有模型 `capabilities` 记录。
   - 无法提前判断模型是否支持 Vision，可能返回误导性的 `poor` 质量。
3. **Release API 地址未配置**
   - `src/api/config.ts` 的 `PROD_BASE_URL` 仍是占位符 `https://your-production-server.com`。
   - Release APK 会请求占位地址，无法连接真实后端。
4. **Provider 数据迁移**
   - 旧版本如果存在单对象结构，当前代码未做自动迁移。
   - 当前 `readProviders` 只接受数组结构，旧结构会被忽略。

## 3. 修复项

- **移除隐藏 DeepSeek fallback**
  - `buildCurrentAIState` 无 Selection 时不再返回 `legacy/DeepSeek`，改为 `invalid/no_selection`。
- **Provider CRUD 完整**
  - 已实现创建 / 读取 / 更新 / 删除。
- **API Key 加密存储**
  - 使用 AES-256-GCM 加密，不再明文保存。
- **AI 连接测试使用选中 Provider**
  - `/api/ai/test` 支持 `providerId`，不会静默调用 DeepSeek。

## 4. 测试结果

- `npm run typecheck`：通过
- `aiConfigState.test.ts`：5/5 通过（含无 Selection 不再 fallback）
- `aiProviders-route.test.ts`：9/9 通过（含 CRUD、多 Provider、连接测试、模型获取）
- 合计：14/14 通过

## 5. 未覆盖 / 待办

1. `/api/ai/analyze` 接入当前 Provider 的 Vision 调用。
2. 模型能力检测（`vision` / `text`）。
3. 旧 `aiProviders.json` 单对象结构自动迁移。
4. Release `PROD_BASE_URL` 配置为真实后端地址。
5. 网络异常分类提示（401 / 403 / 500 / 超时）未完全细化。

## 6. Analyze Routing Fix

- 前端 `analyzeQuestion` 增加 `providerId` 参数。
- MistakeDetail 分析时从 `SettingsRepository` 读取 `ai_selected_provider_id` 并传入。
- 后端 `/api/ai/analyze`：
  - 必须携带 `providerId`，否则返回 `未选择 AI Provider，无法分析`
  - 使用该 Provider 的 `baseUrl` / 解密后的 `apiKey` / model 调用 `/chat/completions`
  - 使用图片 `image_url` + 既有 Vision Prompt
  - 解析并校验 VisionOutput
  - 失败时返回明确错误：`当前模型不支持图片识别` / `当前模型返回空结果` / `当前模型返回结果无法解析`
- 不再使用默认 Qwen/Gemini 隐藏 fallback。

## 7. 测试结果（更新）

- `npm run typecheck`：通过
- `aiProviders-route.test.ts`：10/10（含 Vision analyze 使用 Provider A）
- `aiConfigState.test.ts`：5/5
- 合计：15/15 通过

## 8. Final Consistency Verification

### Release API 地址检查
- `src/api/config.ts` 的 `PROD_BASE_URL` 仍为占位符 `https://your-production-server.com`。
- ⚠️ 需要真实生产 API 地址后才能构建正式 Release APK。
- 未修改为 localhost / debug 地址。

### Provider 删除状态清理
- 删除当前激活 Provider 时，已自动清理：
  - `ai_selected_provider_id`
  - `ai_selected_model`
  - 若删除的是 Vision / Analysis Provider，也清理对应配置
- 删除后下一次 AI 请求会提示未选择 Provider，不会自动 fallback 到 DeepSeek。

### Provider 切换测试
- 新增测试：
  - Provider A → analyze 请求发送到 A endpoint
  - Provider B → analyze 请求发送到 B endpoint
- 验证通过，无旧 baseUrl / model / apiKey 缓存残留。

### 配置生命周期
- 创建 → 保存 → 读取 → 修改 → 删除：后端 CRUD 测试覆盖。

### 最终状态
- Provider 管理、连接测试、模型获取、图片分析均使用当前选中 Provider。
- 无隐藏 DeepSeek fallback。
- Release API 地址是唯一剩余阻塞项（需要真实生产地址）。

## 9. 结论

- AI Provider 系统一致性已完成。
- 除 Release 生产 API 地址外，无其他阻塞项。
