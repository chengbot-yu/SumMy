/**
 * server/src/index.ts —— Express 后端入口。
 *
 * 统一 JSON 错误处理 + 服务健康检查 + AI 分析路由。
 * 开发阶段：0.0.0.0:3001 监听所有网卡（真机可访问）。
 */

import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import aiRoutes from './routes/ai';
import aiProvidersRoutes from './routes/aiProviders';
import analyzeRoutes from './routes/analyze';
import questionRoutes from './routes/question';
import reviewRoutes from './routes/review';
import { jsonErrorHandler, jsonNotFoundHandler } from './middleware/jsonErrorHandler';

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

// JSON 解析（图片 base64 请求体较大，需提高限制）
app.use(express.json({ limit: '25mb' }));

// 健康检查 + 服务状态
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {
      deepseek: !!process.env.DEEPSEEK_API_KEY,
      vision: !!process.env.DASHSCOPE_API_KEY || !!process.env.GEMINI_API_KEY,
    },
  });
});

// AI 路由
app.use('/api', aiRoutes);
app.use('/api/ai', aiProvidersRoutes);
app.use('/api', analyzeRoutes);
app.use('/api', questionRoutes);
app.use('/api', reviewRoutes);

// 404 兜底：返回 JSON 而非 HTML
app.use(jsonNotFoundHandler);

// 统一错误处理器：任何错误返回 JSON，绝不返回 HTML
app.use(jsonErrorHandler);

// 启动
const server = app.listen(PORT, HOST, () => {
  console.log(`[Server] Backend running at http://${HOST}:${PORT}`);
  console.log(`[Server] API endpoint: POST http://${HOST}:${PORT}/api/ai/test`);
  console.log(`[Server] AI analyze: POST http://${HOST}:${PORT}/api/ai/analyze`);
  console.log(`[Server] Health check: GET  http://${HOST}:${PORT}/health`);
  console.log(`[Server] DEEPSEEK_API_KEY configured: ${!!process.env.DEEPSEEK_API_KEY}`);
  console.log(`[Server] VISION provider configured: ${!!process.env.DASHSCOPE_API_KEY || !!process.env.GEMINI_API_KEY}`);
});

process.stdin.resume();

process.on('SIGINT', () => {
  console.log('[Server] shutting down...');
  server.close(() => process.exit(0));
});