import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import {
  cancelBookingTx,
  cancelHoldTx,
  confirmHoldTx,
  createHoldTx,
  expireStaleHolds,
} from '../inventory/inventoryService';
import { requireAuth } from '../middleware/auth';
import { fail } from '../utils/errors';
import { db } from '../utils/firebase';

const createHoldSchema = z.object({
  eventId: z.string().min(1),
  seatCount: z.number().int().min(1).max(500),
});

const confirmHoldSchema = z.object({
  holdId: z.string().min(1),
  idempotencyKey: z.string().trim().min(8).max(256),
});

const cancelHoldSchema = z.object({
  holdId: z.string().min(1),
});

const cancelBookingSchema = z.object({
  bookingId: z.string().min(1),
  reason: z.string().trim().max(300).optional(),
});

export const createHold = onCall(async (request) => {
  const ctx = await requireAuth(request);
  const parsed = createHoldSchema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid hold request.');
  }

  const hold = await createHoldTx({
    userId: ctx.uid,
    eventId: parsed.data.eventId,
    seatCount: parsed.data.seatCount,
  });

  return { hold, serverTime: Date.now() };
});

export const confirmHold = onCall(async (request) => {
  const ctx = await requireAuth(request);
  const parsed = confirmHoldSchema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid confirmation request.');
  }

  const result = await confirmHoldTx({
    userId: ctx.uid,
    holdId: parsed.data.holdId,
    idempotencyKey: parsed.data.idempotencyKey,
  });

  return result;
});

export const cancelHold = onCall(async (request) => {
  const ctx = await requireAuth(request);
  const parsed = cancelHoldSchema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid cancel hold request.');
  }

  return cancelHoldTx({
    userId: ctx.uid,
    holdId: parsed.data.holdId,
  });
});

export const cancelBooking = onCall(async (request) => {
  const ctx = await requireAuth(request);
  const parsed = cancelBookingSchema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid cancel booking request.');
  }

  return cancelBookingTx({
    actorId: ctx.uid,
    actorRole: ctx.role,
    bookingId: parsed.data.bookingId,
    reason: parsed.data.reason,
  });
});

export const getMyBookings = onCall(async (request) => {
  const ctx = await requireAuth(request);
  const snap = await db
    .collection('bookings')
    .where('userId', '==', ctx.uid)
    .orderBy('createdAt', 'desc')
    .limit(100)
    .get();

  return { bookings: snap.docs.map((d) => d.data()) };
});

export const getMyHolds = onCall(async (request) => {
  const ctx = await requireAuth(request);
  const snap = await db
    .collection('holds')
    .where('userId', '==', ctx.uid)
    .orderBy('createdAt', 'desc')
    .limit(100)
    .get();

  // Lazily expire any stale holds belonging to the affected events
  const staleEventIds = new Set<string>();
  const now = Date.now();
  for (const doc of snap.docs) {
    const h = doc.data();
    if (h.status === 'active' && Number(h.expiresAt) <= now) {
      staleEventIds.add(String(h.eventId));
    }
  }

  if (staleEventIds.size > 0) {
    await Promise.all(Array.from(staleEventIds).map((id) => expireStaleHolds(id, 50)));
    const refreshed = await db
      .collection('holds')
      .where('userId', '==', ctx.uid)
      .orderBy('createdAt', 'desc')
      .limit(100)
      .get();
    return { holds: refreshed.docs.map((d) => d.data()), serverTime: Date.now() };
  }

  return { holds: snap.docs.map((d) => d.data()), serverTime: Date.now() };
});

