const PREFIX = 'seatura_confirm_idem_';

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Returns a persistent idempotency key for a specific hold confirmation operation.
 * Reuses the exact same key across network retries until explicitly cleared on a
 * terminal response so duplicate bookings cannot be created.
 */
export function getOrCreateConfirmationIdempotencyKey(holdId: string): string {
  const storageKey = `${PREFIX}${holdId}`;
  try {
    const existing = window.sessionStorage.getItem(storageKey);
    if (existing && existing.length >= 8) {
      return existing;
    }
    const created = `idem-${generateUuid()}`;
    window.sessionStorage.setItem(storageKey, created);
    return created;
  } catch {
    return `idem-${generateUuid()}`;
  }
}

export function clearConfirmationIdempotencyKey(holdId: string): void {
  try {
    window.sessionStorage.removeItem(`${PREFIX}${holdId}`);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

