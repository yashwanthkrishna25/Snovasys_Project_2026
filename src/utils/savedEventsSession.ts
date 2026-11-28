const SESSION_PREFIX = 'seatura_saved_events_';

export function getSessionSavedIds(uid?: string | null): string[] {
  if (typeof window === 'undefined') return [];
  const key = `${SESSION_PREFIX}${uid || 'guest'}`;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function setSessionSavedIds(ids: string[], uid?: string | null): void {
  if (typeof window === 'undefined') return;
  const key = `${SESSION_PREFIX}${uid || 'guest'}`;
  const deduped = Array.from(new Set(ids));
  try {
    window.sessionStorage.setItem(key, JSON.stringify(deduped));
    window.dispatchEvent(new Event('seatura-saved-change'));
  } catch {
    // ignore storage errors
  }
}

export function toggleSessionSavedId(eventId: string, uid?: string | null): string[] {
  const current = getSessionSavedIds(uid);
  const exists = current.includes(eventId);
  const next = exists ? current.filter((id) => id !== eventId) : [...current, eventId];
  setSessionSavedIds(next, uid);
  return next;
}

export function getCombinedSavedIds(
  profileSaved?: string[] | null,
  uid?: string | null
): string[] {
  const sessionList = getSessionSavedIds(uid);
  const profileList = Array.isArray(profileSaved) ? profileSaved : [];
  return Array.from(new Set([...profileList, ...sessionList]));
}

