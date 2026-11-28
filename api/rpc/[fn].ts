import type { IncomingMessage, ServerResponse } from 'node:http';
import { ApiError } from '../_lib/errors.js';
import { dispatchRpc } from '../_lib/rpcDispatcher.js';

interface VercelRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readBody(req: VercelRequest): Promise<unknown> {
  if (req.body !== undefined) return req.body;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

export default async function handler(req: VercelRequest, res: ServerResponse): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: { code: 'invalid-argument', message: 'Use POST.' } });
    return;
  }

  const fnParam = req.query?.fn;
  const fnName = Array.isArray(fnParam) ? fnParam[0] : fnParam;

  if (!fnName || typeof fnName !== 'string') {
    sendJson(res, 400, { error: { code: 'invalid-argument', message: 'Missing RPC function name.' } });
    return;
  }

  try {
    const body = (await readBody(req)) as { data?: unknown } | undefined;
    const authHeader =
      typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
    const result = await dispatchRpc(fnName, body?.data ?? body ?? {}, authHeader);
    sendJson(res, 200, { result });
  } catch (err) {
    if (err instanceof ApiError) {
      sendJson(res, err.httpStatus, { error: { code: err.code, message: err.message } });
      return;
    }
    console.error(`[RPC ${fnName}]`, err);
    sendJson(res, 500, {
      error: { code: 'internal', message: 'An unexpected server error occurred.' },
    });
  }
}

