import { HttpsError, type FunctionsErrorCode } from 'firebase-functions/v2/https';

export function fail(code: FunctionsErrorCode, message: string): never {
  throw new HttpsError(code, message);
}

export function isContentionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: string };
  if (record.code === 10 || record.code === 'aborted' || record.code === 'ABORTED') {
    return true;
  }
  const msg = typeof record.message === 'string' ? record.message.toLowerCase() : '';
  return (
    msg.includes('aborted') ||
    msg.includes('cross-transaction contention') ||
    msg.includes('too much contention') ||
    msg.includes('lock timeout')
  );
}

