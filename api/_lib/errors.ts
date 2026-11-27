export type ApiErrorCode =
  | 'unauthenticated'
  | 'permission-denied'
  | 'invalid-argument'
  | 'not-found'
  | 'already-exists'
  | 'failed-precondition'
  | 'aborted'
  | 'internal';

const STATUS_MAP: Record<ApiErrorCode, number> = {
  unauthenticated: 401,
  'permission-denied': 403,
  'invalid-argument': 400,
  'not-found': 404,
  'already-exists': 409,
  'failed-precondition': 409,
  aborted: 409,
  internal: 500,
};

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly httpStatus: number;

  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.httpStatus = STATUS_MAP[code] ?? 500;
  }
}

export function fail(code: ApiErrorCode, message: string): never {
  throw new ApiError(code, message);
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

