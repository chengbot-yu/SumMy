/**
 * server/src/index.ts —— Express 后端入口。
 *
 * 最小后端服务：只暴露 /api/ai/test 接口。
 * 开发阶段：0.0.0.0:3001 监听所有网卡（真机可访问）。
 */

import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import aiRoutes from './routes/ai';

// 加载环境变量（必须在其他导入之前）
dotenv.config({ path: './server/.env' });

const PORT = parseInt(process.env.PORT ?? '3001', 10);
const HOST = '0.0.0.0';

const app = express();

// CORS：允许来自 Expo 开发服务器的跨域请求
app.use(cors({
  origin: true, // 允许所有来源（开发阶段）
  credentials: true,
}));

// JSON 解析
app.use(express.json({ limit: '1mb' }));

// 健康检查
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// AI 路由
app.use('/api', aiRoutes);

// 启动
app.listen(PORT, HOST, () => {
  console.log(`[Server] Backend running at http://${HOST}:${PORT}`);
  console.log(`[Server] API endpoint: POST http://${HOST}:${PORT}/api/ai/test`);
  console.log(`[Server] Health check: GET  http://${HOST}:${PORT}/health`);
  console.log(`[Server] DEEPSEEK_API_KEY configured: ${!!process.env.DEEPSEEK_API_KEY}`);
});
