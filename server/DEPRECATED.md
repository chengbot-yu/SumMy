# Server 目录状态

## 状态：DEPRECATED（已废弃）

SumMy 已迁移为 Local AI Provider 架构：

- App 直接调用用户配置的 AI Provider
- 不依赖 SumMy 后端服务器
- 客户端不存在 `PROD_BASE_URL` / `API_BASE_URL` 依赖

## 保留原因

- `server/` 保留了历史 AI 代理代码与测试，供开发参考。
- 其中部分路由测试仍可运行，但不是 App 运行所需。

## 不使用说明

用户运行 SumMy App 时：

- 不需要启动 server
- 不需要配置 server/.env
- 所有 AI 请求由 App 直接发送到用户选择的 Provider
