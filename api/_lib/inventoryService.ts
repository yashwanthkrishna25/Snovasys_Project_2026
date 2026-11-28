import { createHash, randomBytes } from 'node:crypto';
import { ApiError, fail, isContentionError } from './errors.js';
import { adminDb } from './firebaseAdmin.js';

export const HOLD_TTL_MS = 120_000;
export const MAX_SEATS_PER_HOLD = 500;
export const EXPIRY_BATCH_SIZE = 50;

export type UserRole = 'user' | 'organizer' | 'admin';
export type PaymentMethod = 'upi_qr' | 'card' | 'netbanking' | 'wallet' | 'free';

export const EVENT_CATEGORIES = [
  'Music',
  'Technology',
  'Education',
  'Business',
  'Sports',
  'Workshops',
  'Art and Culture',
  'Entertainment',
] as const;

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function deriveIdempotencyDocId(userId: string, keyHash: string): string {
  return sha256Hex(`${userId}:${keyHash}`);
}

export function buildRequestFingerprint(holdId: string, userId: string): string {
  return sha256Hex(`confirmHold:${userId}:${holdId}`);
}

export function generateBookingReference(): string {
  const random = randomBytes(3).toString('hex').toUpperCase();
  const timePart = Date.now().toString(36).slice(-4).toUpperCase();
  return `SEA-${timePart}-${random}`;
}

export function generateTransactionRef(): string {
  const random = randomBytes(4).toString('hex').toUpperCase();
  return `TXN-${Date.now().toString(36).toUpperCase()}-${random}`;
}

export function computeAvailableSeats(
  capacity: number,
  activeHeldSeats: number,
  confirmedSeats: number
): number {
  return capacity - activeHeldSeats - confirmedSeats;
}

export function assertInventoryInvariant(
  capacity: number,
  activeHeldSeats: number,
  confirmedSeats: number
): void {
  if (
    !Number.isInteger(capacity) ||
    !Number.isInteger(activeHeldSeats) ||
    !Number.isInteger(confirmedSeats)
  ) {
    fail('internal', 'Inventory counters must remain integers.');
  }
  if (activeHeldSeats < 0 || confirmedSeats < 0 || capacity < 0) {
    fail('internal', 'Inventory counters cannot become negative.');
  }
  if (activeHeldSeats + confirmedSeats > capacity) {
    fail('failed-precondition', 'Inventory invariant violated: held + confirmed exceeds capacity.');
  }
}

export async function writeAuditLog(params: {
  action: string;
  actorId: string;
  actorRole: UserRole | 'system';
  resourceType: string;
  resourceId: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const logRef = adminDb.collection('auditLogs').doc();
  await logRef.set({
    logId: logRef.id,
    action: params.action,
    actorId: params.actorId,
    actorRole: params.actorRole,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    timestamp: Date.now(),
    metadata: params.metadata ?? {},
  });
}

export async function createUserNotification(params: {
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}): Promise<void> {
  const ref = adminDb.collection('notifications').doc();
  await ref.set({
    notificationId: ref.id,
    userId: params.userId,
    title: params.title,
    message: params.message,
    type: params.type,
    read: false,
    createdAt: Date.now(),
  });
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runSerializableTransaction<T>(
  fn: (tx: FirebaseFirestore.Transaction) => Promise<T>,
  maxOuterRetries = 4
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await adminDb.runTransaction(fn, { maxAttempts: 3 });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (isContentionError(err) && attempt < maxOuterRetries) {
        attempt += 1;
        const backoffMs = Math.min(500, 40 * Math.pow(1.8, attempt)) + Math.random() * 120;
        await sleep(backoffMs);
        continue;
      }
      if (isContentionError(err)) {
        fail('aborted', 'High concurrent booking traffic. Please retry your request.');
      }
      throw err;
    }
  }
}

export async function expireSingleHoldTx(holdId: string): Promise<boolean> {
  return runSerializableTransaction(async (tx) => {
    const holdRef = adminDb.collection('holds').doc(holdId);
    const holdSnap = await tx.get(holdRef);
    if (!holdSnap.exists) return false;

    const hold = holdSnap.data()!;
    const now = Date.now();
    if (hold.status !== 'active' || Number(hold.expiresAt) > now) {
      return false;
    }

    const eventRef = adminDb.collection('events').doc(String(hold.eventId));
    const eventSnap = await tx.get(eventRef);
    if (!eventSnap.exists) {
      tx.update(holdRef, { status: 'expired' });
      return true;
    }

    const event = eventSnap.data()!;
    const capacity = Number(event.capacity);
    const currentHeld = Number(event.activeHeldSeats ?? 0);
    const confirmedSeats = Number(event.confirmedSeats ?? 0);
    const seatCount = Number(hold.seatCount);

    const newActiveHeldSeats = Math.max(0, currentHeld - seatCount);
    const newAvailableSeats = computeAvailableSeats(capacity, newActiveHeldSeats, confirmedSeats);
    assertInventoryInvariant(capacity, newActiveHeldSeats, confirmedSeats);

    const releaseSeats = Array.isArray(hold.selectedSeats) ? (hold.selectedSeats as string[]) : [];
    const releaseSet = new Set(releaseSeats);
    const existingHeldIds = Array.isArray(event.heldSeatIds) ? (event.heldSeatIds as string[]) : [];
    const nextHeldSeatIds =
      releaseSet.size > 0 ? existingHeldIds.filter((s) => !releaseSet.has(s)) : existingHeldIds;

    tx.update(holdRef, { status: 'expired' });
    tx.update(eventRef, {
      activeHeldSeats: newActiveHeldSeats,
      availableSeats: newAvailableSeats,
      heldSeatIds: nextHeldSeatIds,
      updatedAt: now,
    });

    return true;
  });
}

export async function expireStaleHoldsBatch(
  eventId?: string,
  maxToProcess = 200
): Promise<{ scannedCount: number; expiredCount: number }> {
  let scannedCount = 0;
  let expiredCount = 0;

  while (scannedCount < maxToProcess) {
    const now = Date.now();
    const snap = eventId
      ? await adminDb
          .collection('holds')
          .where('eventId', '==', eventId)
          .limit(300)
          .get()
      : await adminDb
          .collection('holds')
          .where('status', '==', 'active')
          .limit(300)
          .get();

    if (snap.empty) break;

    const expiredDocs = snap.docs
      .filter((d) => {
        const h = d.data();
        return h.status === 'active' && Number(h.expiresAt) <= now;
      })
      .slice(0, Math.min(EXPIRY_BATCH_SIZE, maxToProcess - scannedCount));

    if (expiredDocs.length === 0) break;

    scannedCount += expiredDocs.length;
    for (const docSnap of expiredDocs) {
      const released = await expireSingleHoldTx(docSnap.id);
      if (released) {
        expiredCount += 1;
      }
    }

    if (expiredDocs.length < EXPIRY_BATCH_SIZE) break;
  }

  return { scannedCount, expiredCount };
}

export async function createHoldTx(params: {
  userId: string;
  eventId: string;
  seatCount: number;
  selectedSeats?: string[];
}): Promise<Record<string, unknown>> {
  const { userId, eventId, seatCount, selectedSeats } = params;

  if (!eventId || typeof eventId !== 'string') {
    fail('invalid-argument', 'A valid eventId is required.');
  }
  if (
    typeof seatCount !== 'number' ||
    !Number.isFinite(seatCount) ||
    !Number.isInteger(seatCount) ||
    seatCount < 1 ||
    seatCount > MAX_SEATS_PER_HOLD
  ) {
    fail(
      'invalid-argument',
      `seatCount must be a positive integer between 1 and ${MAX_SEATS_PER_HOLD}.`
    );
  }

  let normalizedSeats: string[] = [];
  if (selectedSeats && selectedSeats.length > 0) {
    normalizedSeats = selectedSeats.map((s) => String(s).trim().toUpperCase());
    if (new Set(normalizedSeats).size !== normalizedSeats.length) {
      fail('invalid-argument', 'Duplicate seat labels selected.');
    }
    if (normalizedSeats.length !== seatCount) {
      fail('invalid-argument', 'Selected seat count must match seat labels count.');
    }
    if (!normalizedSeats.every((s) => /^[A-Z]{1,3}\d{1,4}$/.test(s))) {
      fail('invalid-argument', 'Invalid seat label format.');
    }
  }

  await expireStaleHoldsBatch(eventId, 100);

  const preCheckRef = adminDb.collection('events').doc(eventId);
  const preSnap = await preCheckRef.get();
  if (preSnap.exists) {
    const evData = preSnap.data()!;
    if (
      evData.status === 'published' &&
      evData.bookingClosesAt &&
      Date.now() >= Number(evData.bookingClosesAt)
    ) {
      await preCheckRef.update({ status: 'closed', updatedAt: Date.now() });
    }
  }

  const holdRef = adminDb.collection('holds').doc();

  return runSerializableTransaction(async (tx) => {
    const eventRef = adminDb.collection('events').doc(eventId);
    const eventSnap = await tx.get(eventRef);

    if (!eventSnap.exists) {
      fail('not-found', 'Event not found.');
    }

    const event = eventSnap.data()!;
    if (
      event.status === 'closed' ||
      (event.bookingClosesAt && Date.now() >= Number(event.bookingClosesAt))
    ) {
      fail('failed-precondition', 'Ticket bookings are closed for this event.');
    }
    if (event.status !== 'published') {
      fail('failed-precondition', 'This event is not currently open for booking.');
    }

    const capacity = Number(event.capacity);
    const activeHeldSeats = Number(event.activeHeldSeats ?? 0);
    const confirmedSeats = Number(event.confirmedSeats ?? 0);
    const available = computeAvailableSeats(capacity, activeHeldSeats, confirmedSeats);

    if (seatCount > available) {
      fail(
        'failed-precondition',
        available <= 0
          ? 'No seats are currently available for this event.'
          : `Only ${available} seat(s) available.`
      );
    }

    const existingHeldIds = Array.isArray(event.heldSeatIds) ? (event.heldSeatIds as string[]) : [];
    const existingConfirmedIds = Array.isArray(event.confirmedSeatIds)
      ? (event.confirmedSeatIds as string[])
      : [];
    const occupiedSet = new Set([...existingHeldIds, ...existingConfirmedIds]);
    const conflicting = normalizedSeats.filter((s) => occupiedSet.has(s));
    if (conflicting.length > 0) {
      fail(
        'failed-precondition',
        `Seat(s) ${conflicting.join(', ')} are already locked or booked. Please choose open seats.`
      );
    }

    const now = Date.now();
    const expiresAt = now + HOLD_TTL_MS;
    const newActiveHeldSeats = activeHeldSeats + seatCount;
    const newAvailableSeats = computeAvailableSeats(capacity, newActiveHeldSeats, confirmedSeats);
    const pricePerSeat = Number(event.pricePerSeat ?? 0);
    const currency = String(event.currency ?? 'INR');

    assertInventoryInvariant(capacity, newActiveHeldSeats, confirmedSeats);

    const holdDoc = {
      holdId: holdRef.id,
      eventId,
      eventTitle: String(event.title ?? ''),
      eventDate: String(event.eventDate ?? ''),
      eventVenue: `${String(event.venue ?? '')}, ${String(event.city ?? '')}`,
      userId,
      seatCount,
      selectedSeats: normalizedSeats,
      pricePerSeat,
      totalAmount: pricePerSeat * seatCount,
      currency,
      status: 'active',
      createdAt: now,
      expiresAt,
      confirmedAt: null,
      cancelledAt: null,
    };

    tx.set(holdRef, holdDoc);
    tx.update(eventRef, {
      activeHeldSeats: newActiveHeldSeats,
      availableSeats: newAvailableSeats,
      heldSeatIds: normalizedSeats.length > 0 ? [...existingHeldIds, ...normalizedSeats] : existingHeldIds,
      updatedAt: now,
    });

    return holdDoc;
  });
}

export async function confirmHoldTx(params: {
  userId: string;
  userEmail?: string;
  holdId: string;
  idempotencyKey: string;
  paymentMethod?: PaymentMethod;
  cardLast4?: string | null;
  upiId?: string | null;
}): Promise<{ booking: Record<string, unknown>; idempotentReplay: boolean }> {
  const { userId, userEmail = '', holdId, paymentMethod, cardLast4, upiId } = params;
  const idempotencyKey = typeof params.idempotencyKey === 'string' ? params.idempotencyKey.trim() : '';

  if (!holdId || typeof holdId !== 'string') {
    fail('invalid-argument', 'A valid holdId is required.');
  }
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 256) {
    fail('invalid-argument', 'A valid idempotencyKey (8-256 characters) is required.');
  }

  const keyHash = sha256Hex(idempotencyKey);
  const idempotencyDocId = deriveIdempotencyDocId(userId, keyHash);
  const requestFingerprint = buildRequestFingerprint(holdId, userId);

  const bookingRef = adminDb.collection('bookings').doc();
  const paymentRef = adminDb.collection('payments').doc();
  const bookingReference = generateBookingReference();
  const transactionRef = generateTransactionRef();

  let expiredHoldDetected = false;

  try {
    const result = await runSerializableTransaction(async (tx) => {
      const idempotencyRef = adminDb.collection('idempotencyKeys').doc(idempotencyDocId);
      const idempotencySnap = await tx.get(idempotencyRef);

      if (idempotencySnap.exists) {
        const existing = idempotencySnap.data()!;
        if (existing.requestFingerprint !== requestFingerprint) {
          fail(
            'already-exists',
            'This idempotency key was already used for a different confirmation request.'
          );
        }
        return {
          booking: existing.result as Record<string, unknown>,
          idempotentReplay: true,
        };
      }

      const holdRef = adminDb.collection('holds').doc(holdId);
      const holdSnap = await tx.get(holdRef);
      if (!holdSnap.exists) {
        fail('not-found', 'Hold not found.');
      }

      const hold = holdSnap.data()!;
      if (hold.userId !== userId) {
        fail('permission-denied', 'You are not authorized to confirm another user’s hold.');
      }

      if (hold.status !== 'active') {
        fail(
          'failed-precondition',
          `Cannot confirm hold because its current status is "${String(hold.status)}".`
        );
      }

      const now = Date.now();
      if (now > Number(hold.expiresAt)) {
        expiredHoldDetected = true;
        fail('failed-precondition', 'This hold has expired and can no longer be confirmed.');
      }

      const eventRef = adminDb.collection('events').doc(String(hold.eventId));
      const eventSnap = await tx.get(eventRef);
      if (!eventSnap.exists) {
        fail('not-found', 'Associated event no longer exists.');
      }

      const event = eventSnap.data()!;
      const capacity = Number(event.capacity);
      const activeHeldSeats = Number(event.activeHeldSeats ?? 0);
      const confirmedSeats = Number(event.confirmedSeats ?? 0);
      const seatCount = Number(hold.seatCount);

      const newActiveHeldSeats = activeHeldSeats - seatCount;
      const newConfirmedSeats = confirmedSeats + seatCount;
      const newAvailableSeats = computeAvailableSeats(
        capacity,
        newActiveHeldSeats,
        newConfirmedSeats
      );

      assertInventoryInvariant(capacity, newActiveHeldSeats, newConfirmedSeats);

      const unitPrice = Number(event.pricePerSeat ?? hold.pricePerSeat ?? 0);
      const totalAmount = unitPrice * seatCount;
      const currency = String(event.currency ?? hold.currency ?? 'INR');
      const resolvedMethod: PaymentMethod =
        totalAmount <= 0 ? 'free' : (paymentMethod ?? 'upi_qr');
      const resolvedPaymentStatus = totalAmount <= 0 ? 'free' : 'paid';
      const holdSeats = Array.isArray(hold.selectedSeats) ? (hold.selectedSeats as string[]) : [];
      const holdSeatSet = new Set(holdSeats);
      const existingHeldIds = Array.isArray(event.heldSeatIds)
        ? (event.heldSeatIds as string[])
        : [];
      const existingConfirmedIds = Array.isArray(event.confirmedSeatIds)
        ? (event.confirmedSeatIds as string[])
        : [];
      const nextHeldIds =
        holdSeatSet.size > 0 ? existingHeldIds.filter((s) => !holdSeatSet.has(s)) : existingHeldIds;
      const nextConfirmedIds =
        holdSeats.length > 0
          ? Array.from(new Set([...existingConfirmedIds, ...holdSeats]))
          : existingConfirmedIds;

      const bookingDoc = {
        bookingId: bookingRef.id,
        eventId: String(hold.eventId),
        eventTitle: String(event.title ?? hold.eventTitle ?? ''),
        eventDate: String(event.eventDate ?? hold.eventDate ?? ''),
        eventStartTime: String(event.startTime ?? ''),
        eventVenue: String(event.venue ?? ''),
        eventCity: String(event.city ?? ''),
        userId,
        holdId,
        seatCount,
        seatLabels: holdSeats,
        pricePerSeat: unitPrice,
        totalAmount,
        currency,
        paymentId: paymentRef.id,
        paymentMethod: resolvedMethod,
        paymentStatus: resolvedPaymentStatus,
        transactionRef,
        status: 'confirmed',
        idempotencyKeyHash: keyHash,
        createdAt: now,
        confirmedAt: now,
        cancelledAt: null,
        bookingReference,
      };

      const paymentDoc = {
        paymentId: paymentRef.id,
        bookingId: bookingRef.id,
        bookingReference,
        holdId,
        eventId: String(hold.eventId),
        eventTitle: String(event.title ?? hold.eventTitle ?? ''),
        organizerId: String(event.organizerId ?? ''),
        userId,
        userEmail,
        seatCount,
        unitPrice,
        amount: totalAmount,
        currency,
        method: resolvedMethod,
        cardLast4: cardLast4 ?? null,
        upiId: upiId ?? null,
        transactionRef,
        status: resolvedPaymentStatus,
        createdAt: now,
        refundedAt: null,
      };

      tx.set(bookingRef, bookingDoc);
      tx.set(paymentRef, paymentDoc);
      tx.update(holdRef, { status: 'confirmed', confirmedAt: now });
      tx.set(idempotencyRef, {
        idempotencyDocumentId: idempotencyDocId,
        userId,
        keyHash,
        requestFingerprint,
        bookingId: bookingRef.id,
        result: bookingDoc,
        createdAt: now,
      });
      tx.update(eventRef, {
        activeHeldSeats: newActiveHeldSeats,
        confirmedSeats: newConfirmedSeats,
        availableSeats: newAvailableSeats,
        heldSeatIds: nextHeldIds,
        confirmedSeatIds: nextConfirmedIds,
        updatedAt: now,
      });

      return { booking: bookingDoc, idempotentReplay: false };
    });

    if (!result.idempotentReplay) {
      await createUserNotification({
        userId,
        title: 'Booking Confirmed',
        message: `Reservation ${String(result.booking.bookingReference)} confirmed for ${String(
          result.booking.eventTitle
        )} (${String(result.booking.seatCount)} seat(s)).`,
        type: 'success',
      });
    }

    return result;
  } catch (err) {
    if (expiredHoldDetected) {
      await expireSingleHoldTx(holdId).catch(() => false);
    }
    throw err;
  }
}

export async function cancelHoldTx(params: {
  userId: string;
  holdId: string;
}): Promise<{ holdId: string; status: 'cancelled' }> {
  const { userId, holdId } = params;
  if (!holdId || typeof holdId !== 'string') {
    fail('invalid-argument', 'A valid holdId is required.');
  }

  return runSerializableTransaction(async (tx) => {
    const holdRef = adminDb.collection('holds').doc(holdId);
    const holdSnap = await tx.get(holdRef);
    if (!holdSnap.exists) fail('not-found', 'Hold not found.');

    const hold = holdSnap.data()!;
    if (hold.userId !== userId) {
      fail('permission-denied', 'You are not authorized to cancel another user’s hold.');
    }
    if (hold.status !== 'active') {
      fail('failed-precondition', `Hold cannot be cancelled (status: ${String(hold.status)}).`);
    }

    const eventRef = adminDb.collection('events').doc(String(hold.eventId));
    const eventSnap = await tx.get(eventRef);
    const now = Date.now();

    tx.update(holdRef, { status: 'cancelled', cancelledAt: now });

    if (eventSnap.exists) {
      const event = eventSnap.data()!;
      const capacity = Number(event.capacity);
      const activeHeldSeats = Number(event.activeHeldSeats ?? 0);
      const confirmedSeats = Number(event.confirmedSeats ?? 0);
      const seatCount = Number(hold.seatCount);

      const newActiveHeldSeats = Math.max(0, activeHeldSeats - seatCount);
      const newAvailableSeats = computeAvailableSeats(
        capacity,
        newActiveHeldSeats,
        confirmedSeats
      );
      assertInventoryInvariant(capacity, newActiveHeldSeats, confirmedSeats);

      const releaseSeats = Array.isArray(hold.selectedSeats) ? (hold.selectedSeats as string[]) : [];
      const releaseSet = new Set(releaseSeats);
      const existingHeldIds = Array.isArray(event.heldSeatIds)
        ? (event.heldSeatIds as string[])
        : [];
      const nextHeldSeatIds =
        releaseSet.size > 0
          ? existingHeldIds.filter((s) => !releaseSet.has(s))
          : existingHeldIds;

      tx.update(eventRef, {
        activeHeldSeats: newActiveHeldSeats,
        availableSeats: newAvailableSeats,
        heldSeatIds: nextHeldSeatIds,
        updatedAt: now,
      });
    }

    return { holdId, status: 'cancelled' as const };
  });
}

export async function cancelBookingTx(params: {
  actorId: string;
  actorRole: UserRole;
  bookingId: string;
  reason?: string;
}): Promise<{ bookingId: string; status: 'cancelled' }> {
  const { actorId, actorRole, bookingId, reason } = params;
  if (!bookingId || typeof bookingId !== 'string') {
    fail('invalid-argument', 'A valid bookingId is required.');
  }

  const outcome = await runSerializableTransaction(async (tx) => {
    const bookingRef = adminDb.collection('bookings').doc(bookingId);
    const bookingSnap = await tx.get(bookingRef);
    if (!bookingSnap.exists) fail('not-found', 'Booking not found.');

    const booking = bookingSnap.data()!;
    if (booking.userId !== actorId && actorRole !== 'admin') {
      fail('permission-denied', 'You are not authorized to cancel another user’s booking.');
    }
    if (booking.status !== 'confirmed') {
      fail(
        'failed-precondition',
        `Booking cannot be cancelled (status: ${String(booking.status)}).`
      );
    }

    const eventRef = adminDb.collection('events').doc(String(booking.eventId));
    const eventSnap = await tx.get(eventRef);
    const paymentId = typeof booking.paymentId === 'string' ? booking.paymentId : '';
    const paymentSnap = paymentId
      ? await tx.get(adminDb.collection('payments').doc(paymentId))
      : null;

    const now = Date.now();
    const nextPaymentStatus =
      Number(booking.totalAmount ?? 0) > 0 ? 'refunded' : booking.paymentStatus ?? 'free';

    tx.update(bookingRef, {
      status: 'cancelled',
      paymentStatus: nextPaymentStatus,
      cancelledAt: now,
    });

    if (paymentSnap?.exists) {
      tx.update(paymentSnap.ref, {
        status: nextPaymentStatus,
        refundedAt: now,
      });
    }

    if (eventSnap.exists) {
      const event = eventSnap.data()!;
      const capacity = Number(event.capacity);
      const activeHeldSeats = Number(event.activeHeldSeats ?? 0);
      const confirmedSeats = Number(event.confirmedSeats ?? 0);
      const seatCount = Number(booking.seatCount);

      const newConfirmedSeats = Math.max(0, confirmedSeats - seatCount);
      const newAvailableSeats = computeAvailableSeats(
        capacity,
        activeHeldSeats,
        newConfirmedSeats
      );
      assertInventoryInvariant(capacity, activeHeldSeats, newConfirmedSeats);

      const releaseSeats = Array.isArray(booking.seatLabels)
        ? (booking.seatLabels as string[])
        : [];
      const releaseSet = new Set(releaseSeats);
      const existingConfirmedIds = Array.isArray(event.confirmedSeatIds)
        ? (event.confirmedSeatIds as string[])
        : [];
      const nextConfirmedIds =
        releaseSet.size > 0
          ? existingConfirmedIds.filter((s) => !releaseSet.has(s))
          : existingConfirmedIds;

      tx.update(eventRef, {
        confirmedSeats: newConfirmedSeats,
        availableSeats: newAvailableSeats,
        confirmedSeatIds: nextConfirmedIds,
        updatedAt: now,
      });
    }

    return {
      bookingId,
      targetUserId: String(booking.userId),
      bookingReference: String(booking.bookingReference ?? ''),
      eventTitle: String(booking.eventTitle ?? ''),
    };
  });

  if (actorRole === 'admin') {
    await writeAuditLog({
      action: 'ADMIN_CANCEL_BOOKING',
      actorId,
      actorRole,
      resourceType: 'booking',
      resourceId: bookingId,
      metadata: {
        bookingReference: outcome.bookingReference,
        targetUserId: outcome.targetUserId,
        reason: reason ?? 'Administrative cancellation',
      },
    });
  }

  await createUserNotification({
    userId: outcome.targetUserId,
    title: 'Booking Cancelled',
    message: `Booking ${outcome.bookingReference} for ${outcome.eventTitle} has been cancelled and seats were released.`,
    type: 'warning',
  });

  return { bookingId, status: 'cancelled' };
}

export async function reconcileEventInventoryTx(params: {
  eventId: string;
  actorId: string;
  actorRole: UserRole;
  applyFix?: boolean;
}) {
  const { eventId, actorId, actorRole, applyFix = false } = params;

  await expireStaleHoldsBatch(eventId, 200);

  const [activeHoldsSnap, confirmedBookingsSnap] = await Promise.all([
    adminDb
      .collection('holds')
      .where('eventId', '==', eventId)
      .where('status', '==', 'active')
      .get(),
    adminDb
      .collection('bookings')
      .where('eventId', '==', eventId)
      .where('status', '==', 'confirmed')
      .get(),
  ]);

  const actualActiveHoldSeats = activeHoldsSnap.docs.reduce(
    (sum, doc) => sum + Number(doc.data().seatCount ?? 0),
    0
  );
  const actualConfirmedBookingSeats = confirmedBookingsSnap.docs.reduce(
    (sum, doc) => sum + Number(doc.data().seatCount ?? 0),
    0
  );

  const report = await runSerializableTransaction(async (tx) => {
    const eventRef = adminDb.collection('events').doc(eventId);
    const eventSnap = await tx.get(eventRef);
    if (!eventSnap.exists) fail('not-found', 'Event not found.');

    const event = eventSnap.data()!;
    const capacity = Number(event.capacity);
    const storedHeld = Number(event.activeHeldSeats ?? 0);
    const storedConfirmed = Number(event.confirmedSeats ?? 0);
    const storedAvailable = Number(event.availableSeats ?? 0);

    const calculatedFromCounters = computeAvailableSeats(capacity, storedHeld, storedConfirmed);
    const calculatedFromLedger = computeAvailableSeats(
      capacity,
      actualActiveHoldSeats,
      actualConfirmedBookingSeats
    );

    const countersMatchEquation = storedAvailable === calculatedFromCounters;
    const countersMatchLedger =
      storedHeld === actualActiveHoldSeats && storedConfirmed === actualConfirmedBookingSeats;
    const reconciled = countersMatchEquation && countersMatchLedger;

    if (applyFix && !reconciled) {
      assertInventoryInvariant(capacity, actualActiveHoldSeats, actualConfirmedBookingSeats);
      tx.update(eventRef, {
        activeHeldSeats: actualActiveHoldSeats,
        confirmedSeats: actualConfirmedBookingSeats,
        availableSeats: calculatedFromLedger,
        updatedAt: Date.now(),
      });
    }

    return {
      eventId,
      title: String(event.title ?? ''),
      status: String(event.status ?? 'draft'),
      capacity,
      activeHeldSeats: applyFix ? actualActiveHoldSeats : storedHeld,
      confirmedSeats: applyFix ? actualConfirmedBookingSeats : storedConfirmed,
      storedAvailableSeats: applyFix ? calculatedFromLedger : storedAvailable,
      calculatedAvailableSeats: applyFix ? calculatedFromLedger : calculatedFromCounters,
      actualActiveHoldSeats,
      actualConfirmedBookingSeats,
      reconciled: applyFix ? true : reconciled,
      discrepancy: storedAvailable - calculatedFromLedger,
      fixed: applyFix && !reconciled,
    };
  });

  if (report.fixed) {
    await writeAuditLog({
      action: 'RECONCILE_INVENTORY',
      actorId,
      actorRole,
      resourceType: 'event',
      resourceId: eventId,
      metadata: report,
    });
  }

  return report;
}
