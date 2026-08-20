/**
 * server/src/middleware/jsonErrorHandler.ts —— 统一 JSON 错误处理器。
 *
 * 保证所有错误（body-parser、路由内未捕获、404 等）都以 JSON 返回。
 * 禁止返回 HTML 错误页。
 */

import type { NextFunction, Request, Response } from 'express';

interface AppError extends Error {
  status?: number;
  type?: string;
  code?: string;
}

export function jsonErrorHandler(
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  let status = err.status ?? 500;
  let code = 'INTERNAL_ERROR';

  if (err.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'BAD_JSON';
  } else if (status === 404) {
    code = 'NOT_FOUND';
  }

  console.error('[Error Handler]', status, code, err.message);
  res.status(status).json({
    success: false,
    error: { code, message: err.message || '服务器内部错误' },
  });
}

/** 404 兜底：未匹配路由也返回 JSON。 */
export function jsonNotFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: `路由不存在: ${req.method} ${req.path}` },
  });
}
