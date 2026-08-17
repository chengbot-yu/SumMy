# Phase 4.0 开发报告 —— DeepSeek 安全接入基础设施

> 状态：**完成**。
> 日期：Phase 4.0 收尾日；应用版本：1.0.0；数据库版本：DB_VERSION = 1。
> Git commit: `77be198`

---

## 完成

- ✓ Express 后端服务（server/）独立于移动端
- ✓ DeepSeekClient 统一封装（timeout / retry / 错误分类 / JSON 校验 / 安全日志）
- ✓ POST /api/ai/test 最小测试接口
- ✓ 客户端 API 封装（src/api/）
- ✓ 环境变量安全：.env 只在 server/.env，客户端不接触
- ✓ TypeScript：0 errors（客户端 + 服务端）
- ✓ Jest：94/94 全部通过（82 Phase 3 + 12 Phase 4.0）
- ✓ Metro：1.3MB JS bundle
- ✓ Git diff 已检查：无 API Key 泄露
- ✓ .gitignore 已覆盖 server/.env

## 新增文件

| 文件 | 用途 |
|------|------|
| `server/src/index.ts` | Express 入口（0.0.0.0:3001） |
| `server/src/deepseek/client.ts` | 统一 DeepSeek Client |
| `server/src/deepseek/types.ts` | 类型定义 |
| `server/src/routes/ai.ts` | POST /api/ai/test 路由 |
| `server/src/__tests__/deepseek-client.test.ts` | Client 单元测试（12 项） |
| `server/tsconfig.json` | 服务端 TS 配置 |
| `server/.env.example` | 环境变量模板 |
| `src/api/config.ts` | 客户端 Base URL 配置 |
| `src/api/ai.ts` | 客户端 AI 测试调用 |

## 修改文件

| 文件 | 修改 |
|------|------|
| `package.json` | 新增 server / server:dev scripts + 6 依赖 |
| `.gitignore` | 新增 server/.env |

## DeepSeek Key 安全

- Key 只在 `server/.env`（用户自己创建，不提交 Git）
- 代码中只通过 `process.env.DEEPSEEK_API_KEY` 读取
- 日志只显示 `API key configured: true`
- 客户端完全不接触 Key
- Git 中无任何 Key 泄露

## DeepSeek Client 设计

| 特性 | 实现 |
|------|------|
| Timeout | 30s（可配置） |
| Retry | 最多 2 次（可配置） |
| 退避策略 | 简单递增延迟 |
| 错误分类 | 8 种：NETWORK_ERROR / TIMEOUT / AUTH_ERROR / RATE_LIMIT / BAD_REQUEST / SERVER_ERROR / INVALID_RESPONSE / UNKNOWN_ERROR |
| 可重试 | NETWORK_ERROR / TIMEOUT / RATE_LIMIT / SERVER_ERROR |
| 不可重试 | AUTH_ERROR / BAD_REQUEST |
| JSON 校验 | 严格验证 choices / message / content / usage |
| 安全日志 | 不打印 API Key，不打印完整 Authorization Header |

## 测试结果

| 套件 | 测试数 | 状态 |
|------|--------|------|
| Phase 1：六科常量 | 13 | ✅ |
| Phase 2：图片选择 | 19 | ✅ |
| Phase 2：Picker 流程 | 13 | ✅ |
| Phase 3：数据库初始化/迁移 | 6 | ✅ |
| Phase 3：Repository CRUD/隔离 | 21 | ✅ |
| Phase 3.5：数据完整性 | 10 | ✅ |
| Phase 4.0：DeepSeekClient | 12 | ✅ |
| **合计** | **94** | **全部通过** |

## 真机测试

真机验证需要：
1. 在 `server/.env` 中填入真实的 DeepSeek API Key
2. 运行 `npm run server` 启动后端
3. 运行 `npm start` 启动 Expo
4. 在手机上打开 App
5. 调用 /api/ai/test 接口验证

**注意**：本阶段的真机测试需要用户提供 DeepSeek API Key 并手动启动后端。这是安全设计的一部分——Key 不会被自动处理。

## 遗留问题

1. **真机 AI 测试需要用户手动操作**：需要填写 .env 中的 Key 并启动 server
2. **server/.env 未创建**：需要用户自己创建并填入 Key（模板在 server/.env.example）
3. **CORS 配置**：开发阶段允许所有来源，生产环境需要收紧

## 当前版本

- 应用版本：1.0.0
- 数据库版本：DB_VERSION = 1

## 下一阶段

**Phase 4.1：真机 AI 测试验证**
- 用户填入真实 DeepSeek API Key
- 启动后端
- 在手机上调用 /api/ai/test
- 验证完整链路：Mobile → Backend → DeepSeek → Backend → Mobile

## 状态

**Phase 4.0 完成。等待用户填入 Key 并验证真机 AI 调用。**
