import { onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
  expireStaleHolds as expireStaleHoldsBatch,
  reconcileEventInventoryTx,
} from '../inventory/inventoryService';
import { requireRole } from '../middleware/auth';
import { fail } from '../utils/errors';

/**
 * Scheduled Cloud Function running every 1 minute to automatically expire
 * stale temporary holds and return seats transactionally to event inventory.
 * Note: Cloud Scheduler requires the Firebase Blaze plan in production.
 */
export const scheduledExpireStaleHolds = onSchedule('every 1 minutes', async () => {
  await expireStaleHoldsBatch(undefined, 250);
});

/**
 * Callable endpoint allowing authenticated admins or automated verification
 * runners to trigger stale hold expiration on demand.
 */
export const expireStaleHolds = onCall(async (request) => {
  const ctx = await requireRole(request, ['admin', 'organizer', 'user']);
  const eventId = typeof request.data?.eventId === 'string' ? request.data.eventId : undefined;
  // Non-admins must pass a specific eventId so they only trigger lazy cleanup for an event they inspect
  if (ctx.role !== 'admin' && !eventId) {
    fail('permission-denied', 'eventId is required for non-admin expiry cleanup.');
  }
  const result = await expireStaleHoldsBatch(eventId, 200);
  return { ...result, serverTime: Date.now() };
});

export const reconcileEventInventory = onCall(async (request) => {
  const ctx = await requireRole(request, ['admin']);
  const eventId = typeof request.data?.eventId === 'string' ? request.data.eventId : '';
  const applyFix = Boolean(request.data?.applyFix);

  if (!eventId) {
    fail('invalid-argument', 'eventId is required.');
  }

  const report = await reconcileEventInventoryTx({
    eventId,
    actorId: ctx.uid,
    actorRole: ctx.role,
    applyFix,
  });

  return { report };
});
