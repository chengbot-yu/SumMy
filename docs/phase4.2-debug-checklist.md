# Phase 4.2 Debug Checklist —— 防回归检查清单

> 用途：记录已发现问题、根因、修复方式与检测方法。
> 任何后续修改前必须阅读本清单，避免重复踩坑。

---

## 问题 1：真机 AI 分析 "JSON Parse error: Unexpected character: <"

### 现象
手机 App 点击「开始 AI 分析」→ 显示：
```
分析失败
无法连接到服务器: JSON Parse error: Unexpected character: <
```

### 根因
```
手机发送真实图片 base64（2-10MB）
  ↓
POST /api/ai/analyze
  ↓
express.json({ limit: '1mb' })   ← 请求体超限
  ↓
body-parser 抛 413 PayloadTooLargeError
  ↓
Express 默认错误处理器（未捕获）
  ↓
返回 HTML 错误页（<html>...）
  ↓
客户端 response.json() 解析失败
  ↓
"Unexpected character: <"
```

### 修复
1. `server/src/index.ts`：`express.json({ limit: '1mb' })` → `limit: '25mb'`
2. 新增 `server/src/middleware/jsonErrorHandler.ts`：统一 JSON 错误处理器（413/400/500 → JSON）
3. `server/src/index.ts`：注册 `jsonNotFoundHandler` + `jsonErrorHandler`
4. `src/api/ai.ts`：`safeParseJson()` 安全解析（先检查 content-type，非 JSON 返回友好错误，禁止直接 JSON.parse HTML）

### 如何检测
- Backend：`curl -X POST localhost:3001/api/ai/analyze -d '{"imageBase64":"<2MB base64>","subjectName":"数学"}'` 应返回 JSON 而非 HTML
- 客户端：任意响应若 content-type 非 application/json，走 INVALID_RESPONSE 分支，不崩溃
- 单元测试：`server/src/__tests__/api-contract.test.ts`

---

## 问题 2：Backend 返回 500 但响应体为空

### 现象
`Invoke-WebRequest` 显示 500 + Content-Type application/json + 空 body（PowerShell 读取问题，实际 body 存在）。

### 根因
PowerShell `Invoke-WebRequest` 对非 2xx 响应抛出异常，`$_.Exception.Response` 需要先读取流；部分写法读取失败显示为空。

### 修复
用 `Invoke-RestMethod` 或正确读取 `$_.Exception.Response.GetResponseStream()`。

### 如何检测
- 用 `curl.exe -i` 查看完整响应头 + body
- 或 `Invoke-RestMethod`（自动解析 JSON）

---

## 问题 3：Backend 进程运行旧代码

### 现象
修改 analyze.ts 后，Backend 仍返回旧行为（EMPTY_TEXT 而非新逻辑）。

### 根因
Backend 进程未重启，加载的是旧代码。

### 修复
修改服务端代码后必须重启：`taskkill /PID <pid> /F` + `npm run server`。

### 如何检测
- 启动日志应有 `[PHASE4.2 DEBUG] ANALYZE ROUTE LOADED` 或新版本标记
- `Get-Process -Id <pid> | Select StartTime` 对比文件修改时间

---

## 通用原则

1. 所有 `/api/*` 错误必须返回：
   ```json
   { "success": false, "error": { "code": "", "message": "" } }
   ```
   禁止返回 HTML、空 catch、`console.error` 后无响应。
2. 客户端 `response.json()` 前必须检查 content-type。
3. 图片 base64 请求体大，JSON limit 需 ≥ 25mb。
4. 服务端代码修改后必须重启验证。
5. 修改前：阅读本清单 → 运行测试 → 确认不破坏 Phase 3/4.0/4.1。
