import type { IncomingMessage, ServerResponse } from 'node:http';
import { expireStaleHoldsBatch } from '../_lib/inventoryService.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const secret = process.env.CRON_SECRET;
  const auth = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  if (secret && auth !== `Bearer ${secret}`) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Unauthorized' }));
    return;
  }

  try {
    const result = await expireStaleHoldsBatch(undefined, 250);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, ...result, serverTime: Date.now() }));
  } catch (err) {
    console.error('[CRON expire-holds]', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false }));
  }
}

