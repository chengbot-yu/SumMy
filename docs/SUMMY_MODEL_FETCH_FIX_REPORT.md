# SumMy Model Fetch Fix Report

## 1. 根因

- 前端调用 `POST /api/ai/providers/fetch-models`
- 后端未注册该路由，请求落到 404
- 前端 fallback 显示 `无法获取模型列表`

## 2. 修改文件

- `server/src/routes/aiProviders.ts`（新增）
  - 实现 `POST /providers/fetch-models`
  - 根据用户提供的 `baseUrl` 调用 `{baseUrl}/models`
  - 支持 DeepSeek / Qwen DashScope OpenAI-compatible models endpoint
  - 使用用户 API Key 作为 `Authorization: Bearer`
  - 错误信息脱敏：用 `***` 替换 API Key
- `server/src/index.ts`
  - 注册 `app.use('/api/ai', aiProvidersRoutes)`
- `server/src/__tests__/aiProviders-route.test.ts`（新增）
  - DeepSeek 成功
  - Qwen 成功
  - 上游错误返回
  - 缺少 apiKey 返回 400

## 3. API 实现

请求：

```json
POST /api/ai/providers/fetch-models
{
  "baseUrl": "https://api.deepseek.com",
  "apiKey": "sk-..."
}
```

成功返回：

```json
{
  "success": true,
  "data": { "models": ["deepseek-chat"] },
  "models": [{ "id": "deepseek-chat", "name": "deepseek-chat" }]
}
```

失败返回：

```json
{
  "success": false,
  "error": { "message": "上游错误信息（已脱敏）" }
}
```

## 4. 测试结果

- `npm run typecheck`：通过
- 新增路由测试：4/4 通过
- 全量测试：61 passed / 4 failed
  - 4 个失败均为 golden dataset 相关，与本次改动无关（预期 dataset 4 条，实际 13 条）

## 5. 真机验证

- 后端已启动并验证：
  ```text
  POST /api/ai/providers/fetch-models
  status=200
  {"success":false,"error":{"message":"Authentication Fails, Your api key: ****ummy is invalid"}}
  ```
- 确认路由已存在，不再 404
- 未使用真实 API Key 进行完整模型列表拉取；需要有效 Key 后可在真机 AI 设置中验证

## 6. 结论

- 后端模型获取 API 已补齐
- 错误展示不再出现 `无法获取模型列表：无法获取模型列表` 的重复文案
