/**
 * server/src/routes/aiProviders.ts
 * AI Provider 模型列表获取路由。
 *
 * 只负责转发用户提供的 baseUrl + apiKey 到上游 /models 接口。
 * 不打印、不保存 API Key。
 */

import { Router } from 'express';

const router = Router();

interface UpstreamModel {
  id?: string;
  name?: string;
}

function toModelList(payload: unknown): UpstreamModel[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];
  return data
    .map((item): UpstreamModel | null => {
      if (typeof item === 'string') return { id: item, name: item };
      if (item && typeof item === 'object') {
        const obj = item as { id?: unknown; name?: unknown };
        if (typeof obj.id === 'string') {
          return { id: obj.id, name: typeof obj.name === 'string' ? obj.name : obj.id };
        }
      }
      return null;
    })
    .filter((item): item is UpstreamModel => item !== null);
}

router.post('/providers/fetch-models', async (req, res) => {
  const { baseUrl, apiKey } = (req.body ?? {}) as { baseUrl?: unknown; apiKey?: unknown };

  if (typeof baseUrl !== 'string' || baseUrl.trim() === '' || typeof apiKey !== 'string' || apiKey.trim() === '') {
    res.status(400).json({ success: false, error: { message: '请提供 baseUrl 和 apiKey' } });
    return;
  }

  const url = `${baseUrl.replace(/\/+$/, '')}/models`;

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    const msg = err instanceof Error && err.name === 'TimeoutError' ? '上游请求超时' : '无法连接上游模型服务';
    res.json({ success: false, error: { message: msg } });
    return;
  }

  if (!upstream.ok) {
    let upstreamMessage = `上游返回 HTTP ${upstream.status}`;
    try {
      const body = (await upstream.json()) as { error?: { message?: string }; message?: string };
      upstreamMessage = body.error?.message ?? body.message ?? upstreamMessage;
    } catch {
      // 忽略非 JSON 响应
    }
    // 脱敏：避免上游错误信息泄露 API Key
    upstreamMessage = upstreamMessage.split(apiKey).join('***');
    res.json({ success: false, error: { message: upstreamMessage } });
    return;
  }

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    res.json({ success: false, error: { message: '上游返回了非 JSON 响应' } });
    return;
  }

  const models = toModelList(payload);
  const ids = models.map((m) => m.id).filter((id): id is string => typeof id === 'string');

  res.json({
    success: true,
    data: { models: ids },
    models,
  });
});

export default router;
