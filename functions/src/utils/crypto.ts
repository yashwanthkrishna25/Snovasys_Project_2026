import crypto from 'node:crypto';

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function deriveIdempotencyDocId(userId: string, keyHash: string): string {
  return sha256Hex(`${userId}:${keyHash}`);
}

export function buildRequestFingerprint(holdId: string, userId: string): string {
  return sha256Hex(`confirmHold:${userId}:${holdId}`);
}

export function generateBookingReference(): string {
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  const timePart = Date.now().toString(36).slice(-4).toUpperCase();
  return `SEA-${timePart}-${random}`;
}

export function generateTransactionRef(): string {
  const random = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `TXN-${Date.now().toString(36).toUpperCase()}-${random}`;
}

