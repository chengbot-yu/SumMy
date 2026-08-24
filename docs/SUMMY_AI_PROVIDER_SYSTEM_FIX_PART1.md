# SumMy AI Provider System Fix — Part 1

## 1. 首页搜索框问题

- 现状：首页搜索框只是展示组件，没有 `onPress`、没有导航、没有状态绑定。
- 处理：将搜索卡片设为 `pointerEvents="none"`，明确为不可交互的展示组件，避免“看起来像按钮但点击无反应”的假交互。
- 文件：
  - `src/screens/HomeScreen.tsx`
  - `src/components/GlassCard.tsx`（支持 `pointerEvents` prop）

## 2. AI Provider 多配置支持

- 后端数据结构已确认/保持为数组：
  ```json
  {
    "providers": [
      { "id": "...", "name": "...", "baseUrl": "...", "apiKey": "...", "models": ["..."] }
    ]
  }
  ```
- `POST /api/ai/providers` 每次新增一条配置，不会覆盖已有配置。
- `GET /api/ai/providers` 返回全部 Provider。
- 新增测试：连续保存两个 Provider 后 GET 返回 2 条，互不覆盖。

## 3. AI 连接测试使用当前 Provider

- 前端 `testAiConnection` 增加可选 `providerId` 参数，发送到 `/api/ai/test`。
- Profile 的“AI 连接测试”会从本地 `SettingsRepository` 读取 `ai_selected_provider_id` 并传入。
- 后端 `/api/ai/test` 支持 `providerId`：
  - 根据 ID 从 `server/data/aiProviders.json` 查找 Provider
  - 使用该 Provider 的 `baseUrl` / `apiKey` / 第一个 model 调用 `/chat/completions`
  - 失败时提示 `当前 Provider 连接失败：...`，不会静默 fallback 到 DeepSeek
- 新增测试：配置 Relay Provider 后，AI 连接测试调用 Relay URL，不调用 DeepSeek。

## 4. 修改文件

- `src/screens/HomeScreen.tsx`
- `src/components/GlassCard.tsx`
- `src/api/ai.ts`
- `src/screens/ProfileScreen.tsx`
- `server/src/routes/ai.ts`
- `server/src/__tests__/aiProviders-route.test.ts`

## 5. 测试结果

- `npm run typecheck`：通过
- `npx jest server/src/__tests__/aiProviders-route.test.ts`：8/8 通过
  - Provider 保存 / 读取
  - 多 Provider 不覆盖
  - AI 连接测试使用选中 Provider（不调用 DeepSeek）
  - fetch-models DeepSeek / Qwen / 错误处理

## 6. 限制

- 未修改 Vision、DeepSeek 分析逻辑、数据库结构、上传流程。
