# SumMy Local AI Provider Architecture Migration

## 1. 当前架构

```text
App
 ↓
server /api/ai/analyze
server /api/ai/test
server /api/ai/providers/fetch-models
 ↓
AI Provider（DeepSeek / Qwen / 中转站）
```

当前 Provider 配置存储在服务端 `server/data/aiProviders.json`，App 只保存选中 Provider ID / Model。

## 2. 目标架构

```text
App
 ↓
用户 Provider（baseUrl / model / apiKey 直接使用）
 ↓
AI Provider（DeepSeek / Qwen / 中转站）
```

要求：

- 用户自己提供 API Key
- AI 请求直接从 App 发往用户配置 Provider
- 不依赖 SumMy 后端服务器
- 错题数据保持本地
- 图片仅发送到用户指定的 AI Provider

## 3. 需要迁移的调用链

| 功能 | 当前依赖 | 目标 |
|---|---|---|
| 模型列表获取 | `POST /api/ai/providers/fetch-models` | App 直接请求 `{baseUrl}/models` |
| AI 连接测试 | `POST /api/ai/test` | App 直接请求 `{baseUrl}/chat/completions` |
| 图片分析 | `POST /api/ai/analyze` | App 直接请求 `{baseUrl}/chat/completions` + `image_url` |
| Provider 配置存储 | 服务端 JSON | 本地 SQLite / 安全存储 |

## 4. 需要修改的核心模块

1. `src/api/ai.ts`
   - 移除对 server `/api/ai/analyze`、`/api/ai/test` 的依赖
   - 新增本地 Provider 调用：`fetchModels` / `testConnection` / `analyzeImage`
2. `src/features/aiConfig`
   - Provider 配置改为本地持久化
   - API Key 使用系统安全存储（`expo-secure-store` 或本地加密存储）
   - 删除服务端 CRUD 依赖
3. `src/screens/MistakeDetailScreen.tsx`
   - 图片分析改为调用本地 `analyzeImage`
4. `src/screens/ProfileScreen.tsx`
   - AI 连接测试改为调用本地 `testConnection`
5. `src/features/aiConfig/AIProviderManager.tsx`
   - 模型获取改为调用本地 `fetchModels`

## 5. 安全要求

- API Key 不明文保存
- 不打印日志
- 优先使用 `expo-secure-store`
- 如果无法使用系统安全存储，至少使用本地加密存储

## 6. 测试要求

- DeepSeek：配置 Key → 分析图片 ✅ 待实现
- Qwen DashScope：配置 Key → 分析图片 ✅ 待实现
- 中转站：配置 Key → 分析图片 ✅ 待实现
- 无配置：显示 `请配置 AI Provider`

## 7. Release 影响

- 移除 `PROD_BASE_URL` 依赖
- Release APK 不依赖固定服务器地址
- 用户需自行配置 Provider 后才能使用 AI 功能

## 8. 当前状态

- 本报告完成架构分析与迁移方案。
- 代码迁移尚未执行（涉及客户端安全存储、本地 Provider 调用、Vision 直连等较大改动）。
- 建议作为下一阶段独立实施任务执行。

## 9. 风险

1. 客户端直接调用 AI Provider 会增加 API Key 暴露风险，必须使用安全存储。
2. Vision 请求格式需兼容 DeepSeek / Qwen / 中转站。
3. 无服务器后，模型列表获取与连接测试完全依赖用户 Provider 可用性。
