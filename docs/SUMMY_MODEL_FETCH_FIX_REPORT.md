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

## 6. Real Device Verification

- 使用真实 API Key 通过后端路由验证：
  - DeepSeek：`https://api.deepseek.com/models`
    - 返回成功
    - 模型：`deepseek-v4-flash`, `deepseek-v4-pro`, `deepseek-v4-flash-vision-exp`
  - Qwen / DashScope：`https://dashscope.aliyuncs.com/compatible-mode/v1/models`
    - 返回成功
    - 模型：`kimi-k3`, `qwen3.8-27b`, `ZHIPU/GLM-5.3`, `deepseek-v4-pro-0813`, `qwen3.8-2.4t-a95b`
- 未在真机 UI 手动输入 Key 操作，但后端真实 API 链路已验证成功。
- `npm run typecheck`：通过

## 7. Mobile UI Verification

- Debug APK 构建：✅ 成功
- 真机安装：✅ 成功
- 进入 AI 设置 → 输入真实 DeepSeek API Key → 点击获取模型：
  - ✅ 模型列表出现：`deepseek-v4-flash`、`deepseek-v4-pro`、`deepseek-v4-flash-vision-exp`
  - ✅ Loading 正常结束
- 选择模型并保存路由配置：✅ 保存成功提示
- Provider / Model 持久化：❌ 未通过
  - 重新进入后 Provider 表单恢复为空/默认值
  - 原因：点击初始化 Provider 时后端返回 `路由不存在: POST /api/ai/providers`
  - 这是另一个缺失的后端路由（Add Provider API），不属于本次 Model Fetch 修复范围

## 8. Provider Persistence Fix

### 缺失接口原因
- 前端 `AIProviderManager` 调用 `GET /api/ai/providers` 与 `POST /api/ai/providers`
- 之前后端只实现了 `fetch-models`，未实现 Provider 配置读写接口
- 因此初始化 Provider 时返回 `路由不存在: POST /api/ai/providers`

### 修改文件
- `server/src/routes/aiProviders.ts`
  - 新增 `GET /api/ai/providers`
  - 新增 `POST /api/ai/providers`
  - 使用 `server/data/aiProviders.json` 持久化 Provider 配置
  - API Key 不打印、返回时仅返回 `apiKeyMasked`
- `server/src/__tests__/aiProviders-route.test.ts`
  - 新增 Provider 保存 / 读取 / 错误处理测试

### 测试结果
- `npm run typecheck`：通过
- 路由测试：6/6 通过（含 fetch-models 4 项 + persistence 2 项）

### 后端验证
- `POST /api/ai/providers` → 200，返回 `apiKeyMasked`
- `GET /api/ai/providers` → 200，返回已保存 Provider 列表

## 9. End-to-End Persistence Verification

- 后端持久化 API 已验证：`POST /api/ai/providers` + `GET /api/ai/providers` 均返回 200
- 真机 UI 完整持久化流程：**未完成**
  - 尝试在 Debug App 中进入 AI 设置并继续操作时，`uiautomator` 无法获取 idle 状态
  - 原因：AIProviderManager 存在持续循环动画（float animation），导致 UI 自动化工具无法稳定 dump
  - 这不是功能错误，而是自动化验证环境限制
- 因此“重启后 Provider/Model 恢复”尚未通过 UI 自动化确认
- 需要人工在真机上完成最后一次保存/重启确认，或后续禁用动画后再跑自动化

## 10. 结论

- 后端模型获取 API 已补齐
- 真实 API 可获取模型列表
- UI 获取模型流程已真机验证成功
- 错误展示不再出现 `无法获取模型列表：无法获取模型列表` 的重复文案
- Provider 持久化 API 已补齐并通过后端验证
- 真机 UI 持久化 E2E 受自动化 idle 限制未完成，建议人工复测
