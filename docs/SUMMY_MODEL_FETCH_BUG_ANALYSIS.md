# SumMy Model Fetch Bug Analysis

## 1. 复现步骤

1. 我的 → AI设置 → 展开
2. 填写 API Base URL 和 API Key
3. 点击“获取模型列表”
4. 显示：`无法获取模型列表:无法获取模型列表`

## 2. 请求链路

- 前端文件：`src/features/aiConfig/AIProviderManager.tsx`
- 调用：
  ```ts
  POST ${API_BASE_URL}/api/ai/providers/fetch-models
  Content-Type: application/json
  body: { baseUrl, apiKey }
  ```
- `API_BASE_URL` 来自 `src/api/config.ts`，开发环境指向本地后端。
- 期望后端返回：
  ```json
  { "success": true, "data": { "models": ["..."] } }
  ```

## 3. 错误来源

- 显示代码位置：`src/features/aiConfig/AIProviderManager.tsx` 第 178-181 行
  ```ts
  const json = await res.json();
  if (!json.success || !json.data) {
    setModelsError(json.error?.message ?? '无法获取模型列表');
  }
  ```
- UI 展示：`无法获取模型列表：{modelsError}`
- 因此当 `modelsError` 为 `无法获取模型列表` 时，会出现重复文案。

## 4. 根因判断

**当前后端没有提供 `/api/ai/providers/fetch-models` 路由。**

- `server/src/index.ts` 只注册了：
  - `/api` → aiRoutes
  - `/api` → analyzeRoutes
  - `/api` → questionRoutes
  - `/api` → reviewRoutes
- 未注册 `aiProviders` 路由。
- 全局搜索 `server/src`：没有 `fetch-models` 路由实现。
- 因此请求会落到 404 JSON：
  ```json
  { "success": false, "error": { "code": "NOT_FOUND", "message": "路由不存在: POST /api/ai/providers/fetch-models" } }
  ```
- 如果 Beta 后端是旧版本，旧路由可能返回 `success:false` 且 `error.message` 为空，前端 fallback 为 `无法获取模型列表`，从而产生重复文案。

根因：**模型列表获取的后端路由/服务在当前代码中缺失**（很可能在之前的 Git 清理中随未跟踪 server 文件被移除）。

## 5. 修复建议（暂不执行）

1. 恢复/新增 `server/src/routes/aiProviders.ts`，实现：
   - `POST /api/ai/providers/fetch-models`
   - 接收 `{ baseUrl, apiKey }`
   - 根据 `baseUrl` 判断 Provider（DeepSeek / Qwen DashScope）
   - 调用对应 `GET /models` 接口
   - 返回 `{ success: true, data: { models: [...] } }`
2. 在 `server/src/index.ts` 注册该路由。
3. 前端可增加 `error.message` 去重展示（可选），但根因在后端。
4. Provider 支持：
   - DeepSeek：`GET https://api.deepseek.com/models`
   - Qwen / DashScope：`GET https://dashscope.aliyuncs.com/compatible-mode/v1/models`
   - 均需 `Authorization: Bearer <apiKey>`

## 6. 结论

- 问题不在前端请求格式，而在后端缺少模型列表路由。
- 当前 Beta 环境无法获取模型列表属于预期结果。
