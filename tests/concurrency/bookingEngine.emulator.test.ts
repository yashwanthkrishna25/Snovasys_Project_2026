// @vitest-environment node
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { initializeApp as initializeAdminApp, getApps, deleteApp as deleteAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const PROJECT_ID = 'seatura-demo';

// Ensure Firebase Admin SDK targets emulators
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.GCLOUD_PROJECT = PROJECT_ID;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createHoldTx } = require('../../functions/lib/inventory/inventoryService');

interface ClientActor {
  app: FirebaseApp;
  uid: string;
  call: <TReq, TRes>(name: string, data?: TReq) => Promise<TRes>;
}

async function createActor(
  name: string,
  email: string,
  password = 'Password123!'
): Promise<ClientActor> {
  const app = initializeApp(
    {
      apiKey: 'demo-key',
      authDomain: `${PROJECT_ID}.firebaseapp.com`,
      projectId: PROJECT_ID,
      appId: `1:123:web:${name}`,
    },
    name
  );
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const functions = getFunctions(app);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);

  let cred;
  try {
    cred = await createUserWithEmailAndPassword(auth, email, password);
  } catch {
    cred = await signInWithEmailAndPassword(auth, email, password);
  }

  const call = async <TReq, TRes>(fnName: string, data?: TReq): Promise<TRes> => {
    const fn = httpsCallable<TReq | undefined, TRes>(functions, fnName, { timeout: 180_000 });
    const res = await fn(data);
    return res.data;
  };

  await call('registerUserProfile', { displayName: name });
  await cred.user.getIdToken(true);

  return { app, uid: cred.user.uid, call };
}

describe('SEATURA Concurrency, Idempotency, Expiration & Authorization Suite', () => {
  const createdApps: FirebaseApp[] = [];
  let adminApp: ReturnType<typeof initializeAdminApp>;
  let adminActor: ClientActor;
  let organizerA: ClientActor;
  let organizerB: ClientActor;
  let userA: ClientActor;
  let userB: ClientActor;

  const baseEventPayload = (title: string, capacity: number) => ({
    title,
    description: 'Concurrency-tested SEATURA production event with atomic Firestore inventory.',
    category: 'Technology',
    coverImage: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819',
    venue: 'Grand Hall',
    city: 'Bengaluru',
    country: 'India',
    eventDate: '2026-12-28',
    startTime: '18:00',
    endTime: '21:00',
    capacity,
    status: 'published',
  });

  beforeAll(async () => {
    adminApp =
      getApps().find((a) => a.name === 'admin-test-runner') ??
      initializeAdminApp({ projectId: PROJECT_ID }, 'admin-test-runner');

    const adminAuth = getAdminAuth(adminApp);
    const adminDb = getAdminFirestore(adminApp);

    const runId = Date.now();
    adminActor = await createActor(`admin-${runId}`, `admin-${runId}@seatura.test`);
    await adminAuth.setCustomUserClaims(adminActor.uid, { role: 'admin' });
    await adminDb.collection('users').doc(adminActor.uid).update({ role: 'admin' });
    // Force client token refresh to pick up admin custom claim
    await getAuth(adminActor.app).currentUser?.getIdToken(true);

    organizerA = await createActor(`orgA-${runId}`, `orgA-${runId}@seatura.test`);
    organizerB = await createActor(`orgB-${runId}`, `orgB-${runId}@seatura.test`);
    userA = await createActor(`userA-${runId}`, `userA-${runId}@seatura.test`);
    userB = await createActor(`userB-${runId}`, `userB-${runId}@seatura.test`);

    createdApps.push(adminActor.app, organizerA.app, organizerB.app, userA.app, userB.app);

    // Promote organizerA and organizerB via admin endpoint
    await adminActor.call('assignOrganizerRole', {
      targetUid: organizerA.uid,
      role: 'organizer',
    });
    await adminActor.call('assignOrganizerRole', {
      targetUid: organizerB.uid,
      role: 'organizer',
    });
    await getAuth(organizerA.app).currentUser?.getIdToken(true);
    await getAuth(organizerB.app).currentUser?.getIdToken(true);
  });

  afterAll(async () => {
    await Promise.all(createdApps.map((app) => deleteApp(app).catch(() => undefined)));
    await deleteAdminApp(adminApp).catch(() => undefined);
  });

  it('Tests 1-5 & 9-12: Normal hold, input rejection, confirm, idempotency replay, and fingerprint mismatch', async () => {
    const { event } = await organizerA.call<unknown, { event: { eventId: string } }>(
      'createEvent',
      baseEventPayload('Idempotency & Validation Concert', 5)
    );
    const eventId = event.eventId;

    // Reject zero, negative, decimal, overflow
    await expect(userA.call('createHold', { eventId, seatCount: 0 })).rejects.toThrow();
    await expect(userA.call('createHold', { eventId, seatCount: -2 })).rejects.toThrow();
    await expect(userA.call('createHold', { eventId, seatCount: 1.5 })).rejects.toThrow();
    await expect(userA.call('createHold', { eventId, seatCount: 6 })).rejects.toThrow();

    // Normal hold creation
    const { hold: hold1 } = await userA.call<
      unknown,
      { hold: { holdId: string; expiresAt: number; createdAt: number; seatCount: number } }
    >('createHold', { eventId, seatCount: 2 });
    expect(hold1.seatCount).toBe(2);
    expect(hold1.expiresAt - hold1.createdAt).toBe(120_000);

    // Confirm hold with idempotency key and UPI QR payment
    const idemKey = `idem-confirm-${Date.now()}-key1`;
    const firstConfirm = await userA.call<
      unknown,
      {
        booking: {
          bookingId: string;
          bookingReference: string;
          paymentId: string;
          paymentStatus: string;
          transactionRef: string;
        };
        idempotentReplay: boolean;
      }
    >('confirmHold', {
      holdId: hold1.holdId,
      idempotencyKey: idemKey,
      paymentMethod: 'upi_qr',
      upiId: 'test@upi',
    });
    expect(firstConfirm.idempotentReplay).toBe(false);
    expect(firstConfirm.booking.paymentId).toBeTruthy();

    // Retry with same idempotency key returns exact original booking & payment
    const retryConfirm = await userA.call<
      unknown,
      {
        booking: {
          bookingId: string;
          bookingReference: string;
          paymentId: string;
          transactionRef: string;
        };
        idempotentReplay: boolean;
      }
    >('confirmHold', { holdId: hold1.holdId, idempotencyKey: idemKey });
    expect(retryConfirm.idempotentReplay).toBe(true);
    expect(retryConfirm.booking.bookingId).toBe(firstConfirm.booking.bookingId);
    expect(retryConfirm.booking.bookingReference).toBe(firstConfirm.booking.bookingReference);
    expect(retryConfirm.booking.paymentId).toBe(firstConfirm.booking.paymentId);
    expect(retryConfirm.booking.transactionRef).toBe(firstConfirm.booking.transactionRef);

    // Second hold: test reusing the SAME key with a DIFFERENT holdId -> must reject
    const { hold: hold2 } = await userA.call<unknown, { hold: { holdId: string } }>('createHold', {
      eventId,
      seatCount: 1,
    });
    await expect(
      userA.call('confirmHold', { holdId: hold2.holdId, idempotencyKey: idemKey })
    ).rejects.toThrow();

    // Verify reconciliation
    const { report } = await adminActor.call<
      unknown,
      { report: { reconciled: boolean; availableSeats?: number; storedAvailableSeats: number } }
    >('reconcileEventInventory', { eventId, applyFix: false });
    expect(report.reconciled).toBe(true);
    expect(report.storedAvailableSeats).toBe(2); // 5 - 1 held - 2 confirmed

    // Organizer A can verify ticket check-in once (idempotent), Organizer B is blocked
    const checkIn1 = await organizerA.call<
      unknown,
      { booking: { bookingReference: string }; alreadyCheckedIn: boolean }
    >('verifyTicketCheckIn', { bookingReference: firstConfirm.booking.bookingReference });
    expect(checkIn1.alreadyCheckedIn).toBe(false);

    const checkInRepeat = await organizerA.call<unknown, { alreadyCheckedIn: boolean }>(
      'verifyTicketCheckIn',
      { bookingReference: firstConfirm.booking.bookingReference }
    );
    expect(checkInRepeat.alreadyCheckedIn).toBe(true);

    await expect(
      organizerB.call('verifyTicketCheckIn', {
        bookingReference: firstConfirm.booking.bookingReference,
      })
    ).rejects.toThrow();

    // Admin cannot be self-assigned via registerUserProfile
    await expect(
      userA.call('registerUserProfile', { displayName: 'Hacker', requestedRole: 'admin' })
    ).rejects.toThrow();
  });

  it('Tests 13-17 & 19-21: Ownership, double-cancel protection, organizer isolation, and role security', async () => {
    const { event } = await organizerA.call<unknown, { event: { eventId: string } }>(
      'createEvent',
      baseEventPayload('Authorization Isolation Summit', 10)
    );
    const eventId = event.eventId;

    // Organizer B cannot edit Organizer A's event
    await expect(
      organizerB.call('updateEvent', { eventId, title: 'Hijacked Event' })
    ).rejects.toThrow();

    // Ordinary user cannot call admin APIs
    await expect(adminActor.call('getAdminDashboard')).resolves.toBeDefined();
    await expect(userA.call('getAdminDashboard')).rejects.toThrow();
    await expect(
      userA.call('assignOrganizerRole', { targetUid: userA.uid, role: 'organizer' })
    ).rejects.toThrow();

    // User A creates two holds
    const { hold: holdA1 } = await userA.call<unknown, { hold: { holdId: string } }>('createHold', {
      eventId,
      seatCount: 2,
    });
    const { hold: holdA2 } = await userA.call<unknown, { hold: { holdId: string } }>('createHold', {
      eventId,
      seatCount: 3,
    });

    // User B cannot confirm or cancel User A's hold
    await expect(
      userB.call('confirmHold', { holdId: holdA1.holdId, idempotencyKey: 'idem-theft-attempt-1' })
    ).rejects.toThrow();
    await expect(userB.call('cancelHold', { holdId: holdA1.holdId })).rejects.toThrow();

    // Cancel holdA1 once succeeds, second cancel fails (no double release)
    await expect(userA.call('cancelHold', { holdId: holdA1.holdId })).resolves.toMatchObject({
      status: 'cancelled',
    });
    await expect(userA.call('cancelHold', { holdId: holdA1.holdId })).rejects.toThrow();

    // Confirm holdA2, then verify User B cannot cancel User A's booking
    const { booking } = await userA.call<unknown, { booking: { bookingId: string } }>(
      'confirmHold',
      { holdId: holdA2.holdId, idempotencyKey: `idem-book-a2-${Date.now()}` }
    );
    await expect(userB.call('cancelBooking', { bookingId: booking.bookingId })).rejects.toThrow();

    // Organizer cannot reduce capacity below committed seats (3 confirmed)
    await expect(organizerA.call('updateEvent', { eventId, capacity: 2 })).rejects.toThrow();

    // Repeated booking cancellation releases seats only once
    await expect(userA.call('cancelBooking', { bookingId: booking.bookingId })).resolves.toMatchObject({
      status: 'cancelled',
    });
    await expect(userA.call('cancelBooking', { bookingId: booking.bookingId })).rejects.toThrow();

    const avail = await userA.call<unknown, { availableSeats: number }>('getLiveAvailability', {
      eventId,
    });
    expect(avail.availableSeats).toBe(10);
  });

  it('Tests 8 & 18: Hold expiration releases seats and expiration vs confirmation race produces one valid outcome', async () => {
    const adminDb = getAdminFirestore(adminApp);
    const { event } = await organizerA.call<unknown, { event: { eventId: string } }>(
      'createEvent',
      baseEventPayload('Expiry & Race Test', 4)
    );
    const eventId = event.eventId;

    const { hold: hold1 } = await userA.call<unknown, { hold: { holdId: string } }>('createHold', {
      eventId,
      seatCount: 2,
    });

    // Simulate TTL expiration by setting expiresAt in the past on the server document
    await adminDb.collection('holds').doc(hold1.holdId).update({ expiresAt: Date.now() - 5000 });

    // Confirming an expired hold must fail and trigger release
    await expect(
      userA.call('confirmHold', { holdId: hold1.holdId, idempotencyKey: `idem-exp-${Date.now()}` })
    ).rejects.toThrow();

    const availAfterExpire = await userA.call<
      unknown,
      { availableSeats: number; activeHeldSeats: number }
    >('getLiveAvailability', { eventId });
    expect(availAfterExpire.availableSeats).toBe(4);
    expect(availAfterExpire.activeHeldSeats).toBe(0);

    // Race test: hold2 expires while confirmHold and expireStaleHolds run concurrently
    const { hold: hold2 } = await userA.call<unknown, { hold: { holdId: string } }>('createHold', {
      eventId,
      seatCount: 2,
    });
    await adminDb.collection('holds').doc(hold2.holdId).update({ expiresAt: Date.now() - 10 });

    await Promise.allSettled([
      userA.call('confirmHold', { holdId: hold2.holdId, idempotencyKey: `idem-race-${Date.now()}` }),
      adminActor.call('expireStaleHolds', { eventId }),
    ]);

    const { report } = await adminActor.call<
      unknown,
      {
        report: {
          reconciled: boolean;
          activeHeldSeats: number;
          confirmedSeats: number;
          storedAvailableSeats: number;
        };
      }
    >('reconcileEventInventory', { eventId, applyFix: false });
    expect(report.reconciled).toBe(true);
    expect(report.activeHeldSeats + report.confirmedSeats + report.storedAvailableSeats).toBe(4);
  });

  it('Test 6: Simultaneous authenticated HTTP Cloud Function callers racing for limited seats never oversell', async () => {
    const { event: twoWayEvent } = await organizerA.call<unknown, { event: { eventId: string } }>(
      'createEvent',
      baseEventPayload('Two-User Final Seat Drop', 1)
    );
    const twoWayResults = await Promise.allSettled([
      userA.call('createHold', { eventId: twoWayEvent.eventId, seatCount: 1 }),
      userB.call('createHold', { eventId: twoWayEvent.eventId, seatCount: 1 }),
    ]);
    expect(twoWayResults.filter((r) => r.status === 'fulfilled').length).toBe(1);

    const { event: fourWayEvent } = await organizerA.call<unknown, { event: { eventId: string } }>(
      'createEvent',
      baseEventPayload('Four-Client HTTP Cloud Function Race', 2)
    );
    const fourWayResults = await Promise.allSettled([
      userA.call('createHold', { eventId: fourWayEvent.eventId, seatCount: 1 }),
      userB.call('createHold', { eventId: fourWayEvent.eventId, seatCount: 1 }),
      organizerA.call('createHold', { eventId: fourWayEvent.eventId, seatCount: 1 }),
      organizerB.call('createHold', { eventId: fourWayEvent.eventId, seatCount: 1 }),
    ]);
    expect(fourWayResults.filter((r) => r.status === 'fulfilled').length).toBe(2);

    const { report } = await adminActor.call<
      unknown,
      { report: { reconciled: boolean; activeHeldSeats: number; storedAvailableSeats: number } }
    >('reconcileEventInventory', { eventId: fourWayEvent.eventId, applyFix: false });
    expect(report.reconciled).toBe(true);
    expect(report.activeHeldSeats).toBe(2);
    expect(report.storedAvailableSeats).toBe(0);
  });

  it('Test 7: 100 concurrent users compete for capacity=1 and 50 compete for limited capacity=15 against Firestore Emulator with zero overselling', async () => {
    const runTag = Date.now();
    const adminAuth = getAdminAuth(adminApp);
    const adminDb = getAdminFirestore(adminApp);

    // Provision 100 independent authenticated test users in Auth & Firestore Emulators
    const uids: string[] = [];
    for (let i = 0; i < 100; i++) {
      const email = `contend-${runTag}-${i}@seatura.test`;
      const userRecord = await adminAuth.createUser({
        email,
        password: 'Password123!',
        displayName: `Contender ${i}`,
      });
      await adminDb.collection('users').doc(userRecord.uid).set({
        uid: userRecord.uid,
        displayName: `Contender ${i}`,
        email,
        photoURL: null,
        role: 'user',
        status: 'active',
        emailVerified: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      uids.push(userRecord.uid);
    }

    // Test 7a: Capacity = 1, 100 simultaneous backend createHoldTx transactions against Firestore Emulator
    const { event: singleSeatEvent } = await organizerA.call<
      unknown,
      { event: { eventId: string } }
    >('createEvent', baseEventPayload('Single Seat Flash Drop', 1));

    const singleResults = await Promise.allSettled(
      uids.map((uid) =>
        createHoldTx({ userId: uid, eventId: singleSeatEvent.eventId, seatCount: 1 })
      )
    );

    const singleWins = singleResults.filter((r) => r.status === 'fulfilled');
    expect(singleWins.length).toBe(1);

    const { report: singleReport } = await adminActor.call<
      unknown,
      {
        report: {
          reconciled: boolean;
          capacity: number;
          activeHeldSeats: number;
          confirmedSeats: number;
          storedAvailableSeats: number;
        };
      }
    >('reconcileEventInventory', { eventId: singleSeatEvent.eventId, applyFix: false });

    expect(singleReport.reconciled).toBe(true);
    expect(singleReport.activeHeldSeats + singleReport.confirmedSeats).toBe(1);
    expect(singleReport.storedAvailableSeats).toBe(0);

    // Test 7b: Capacity = 15, 50 simultaneous backend createHoldTx transactions requesting 1-3 seats each
    const { event: limitedEvent } = await organizerA.call<
      unknown,
      { event: { eventId: string } }
    >('createEvent', baseEventPayload('Limited 15-Seat Salon', 15));

    const fiftyResults = await Promise.allSettled(
      uids.slice(0, 50).map((uid, idx) =>
        createHoldTx({
          userId: uid,
          eventId: limitedEvent.eventId,
          seatCount: (idx % 3) + 1,
        })
      )
    );

    expect(fiftyResults.filter((r) => r.status === 'fulfilled').length).toBeGreaterThan(0);

    const { report: limitedReport } = await adminActor.call<
      unknown,
      {
        report: {
          reconciled: boolean;
          capacity: number;
          activeHeldSeats: number;
          confirmedSeats: number;
          storedAvailableSeats: number;
        };
      }
    >('reconcileEventInventory', { eventId: limitedEvent.eventId, applyFix: false });

    expect(limitedReport.reconciled).toBe(true);
    expect(limitedReport.activeHeldSeats + limitedReport.confirmedSeats).toBeLessThanOrEqual(15);
    expect(limitedReport.storedAvailableSeats).toBe(
      15 - limitedReport.activeHeldSeats - limitedReport.confirmedSeats
    );
  }, 180000);

  it('Locks named 3D seats atomically across holds/bookings and blocks expired bookingClosesAt events', async () => {
    const { event: ev } = await organizerA.call<unknown, { event: { eventId: string } }>(
      'createEvent',
      baseEventPayload('3D Seat Lock Show', 10)
    );

    // User A locks seats A1 and A2
    const { hold: holdA } = await userA.call<unknown, { hold: { holdId: string } }>('createHold', {
      eventId: ev.eventId,
      seatCount: 2,
      selectedSeats: ['A1', 'A2'],
    });

    // User B tries to select A2 concurrently -> must fail server-side
    await expect(
      userB.call('createHold', {
        eventId: ev.eventId,
        seatCount: 1,
        selectedSeats: ['A2'],
      })
    ).rejects.toThrow();

    // User A confirms -> A1 and A2 move to confirmedSeatIds permanently
    const { booking: bookingA } = await userA.call<
      unknown,
      { booking: { bookingId: string; seatLabels?: string[] } }
    >('confirmHold', {
      holdId: holdA.holdId,
      idempotencyKey: `idem-3d-${Date.now()}`,
      paymentMethod: 'upi_qr',
    });
    expect(bookingA.seatLabels).toEqual(['A1', 'A2']);

    // Still blocked after payment
    await expect(
      userB.call('createHold', {
        eventId: ev.eventId,
        seatCount: 1,
        selectedSeats: ['A1'],
      })
    ).rejects.toThrow();

    // Cancel releases A1 and A2 back to open seats
    await userA.call('cancelBooking', { bookingId: bookingA.bookingId });
    const { hold: holdB } = await userB.call<unknown, { hold: { holdId: string } }>('createHold', {
      eventId: ev.eventId,
      seatCount: 1,
      selectedSeats: ['A1'],
    });
    expect(holdB.holdId).toBeTruthy();

    // Expired bookingClosesAt automatically closes bookings
    const { event: timedEv } = await organizerA.call<unknown, { event: { eventId: string } }>(
      'createEvent',
      {
        ...baseEventPayload('Auto-Closing Workshop', 10),
        bookingClosesAt: Date.now() - 5000,
      }
    );
    await expect(
      userA.call('createHold', { eventId: timedEv.eventId, seatCount: 1 })
    ).rejects.toThrow();
  });
});

