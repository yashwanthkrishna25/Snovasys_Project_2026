// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'seatura-demo';

describe('Firestore Security Rules', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const rules = fs.readFileSync(path.resolve(__dirname, '../../firebase/firestore.rules'), 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        host: '127.0.0.1',
        port: 8080,
        rules,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', 'userA'), {
        uid: 'userA',
        displayName: 'User A',
        email: 'a@seatura.test',
        photoURL: null,
        role: 'user',
        status: 'active',
        emailVerified: true,
        createdAt: 1000,
        updatedAt: 1000,
      });
      await setDoc(doc(db, 'users', 'userB'), {
        uid: 'userB',
        displayName: 'User B',
        email: 'b@seatura.test',
        photoURL: null,
        role: 'user',
        status: 'active',
        emailVerified: true,
        createdAt: 1000,
        updatedAt: 1000,
      });
      await setDoc(doc(db, 'events', 'evPub'), {
        eventId: 'evPub',
        title: 'Published Concert',
        organizerId: 'org1',
        status: 'published',
        capacity: 50,
        activeHeldSeats: 0,
        confirmedSeats: 0,
        availableSeats: 50,
      });
      await setDoc(doc(db, 'events', 'evDraft'), {
        eventId: 'evDraft',
        title: 'Draft Event',
        organizerId: 'org1',
        status: 'draft',
        capacity: 50,
        activeHeldSeats: 0,
        confirmedSeats: 0,
        availableSeats: 50,
      });
      await setDoc(doc(db, 'holds', 'holdB'), {
        holdId: 'holdB',
        eventId: 'evPub',
        userId: 'userB',
        seatCount: 2,
        status: 'active',
      });
      await setDoc(doc(db, 'bookings', 'bookB'), {
        bookingId: 'bookB',
        eventId: 'evPub',
        userId: 'userB',
        seatCount: 2,
        status: 'confirmed',
      });
      await setDoc(doc(db, 'payments', 'payB'), {
        paymentId: 'payB',
        bookingId: 'bookB',
        userId: 'userB',
        amount: 998,
        status: 'paid',
      });
      await setDoc(doc(db, 'idempotencyKeys', 'idem1'), {
        idempotencyDocumentId: 'idem1',
        userId: 'userB',
      });
      await setDoc(doc(db, 'auditLogs', 'log1'), {
        logId: 'log1',
        action: 'CREATE_EVENT',
      });
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it('allows public read on published events but blocks reading draft events', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(anonDb, 'events', 'evPub')));
    await assertFails(getDoc(doc(anonDb, 'events', 'evDraft')));
  });

  it('blocks direct client writes to events, holds, bookings, and idempotencyKeys', async () => {
    const userADb = testEnv.authenticatedContext('userA', { role: 'user' }).firestore();
    await assertFails(
      updateDoc(doc(userADb, 'events', 'evPub'), { availableSeats: 999 })
    );
    await assertFails(
      setDoc(doc(userADb, 'holds', 'fakeHold'), { userId: 'userA', seatCount: 1 })
    );
    await assertFails(
      setDoc(doc(userADb, 'bookings', 'fakeBook'), { userId: 'userA', seatCount: 1 })
    );
    await assertFails(
      setDoc(doc(userADb, 'payments', 'fakePay'), { userId: 'userA', amount: 0 })
    );
    await assertFails(getDoc(doc(userADb, 'idempotencyKeys', 'idem1')));
  });

  it('prevents IDOR reads across users for holds, bookings, payments, and profiles', async () => {
    const userADb = testEnv.authenticatedContext('userA', { role: 'user' }).firestore();
    await assertFails(getDoc(doc(userADb, 'holds', 'holdB')));
    await assertFails(getDoc(doc(userADb, 'bookings', 'bookB')));
    await assertFails(getDoc(doc(userADb, 'payments', 'payB')));
    await assertFails(getDoc(doc(userADb, 'users', 'userB')));
    await assertSucceeds(getDoc(doc(userADb, 'users', 'userA')));
  });

  it('prevents users from elevating their own role to admin or organizer', async () => {
    const userADb = testEnv.authenticatedContext('userA', { role: 'user' }).firestore();
    await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { role: 'admin' }));
    await assertFails(updateDoc(doc(userADb, 'users', 'userA'), { role: 'organizer' }));
    await assertSucceeds(
      updateDoc(doc(userADb, 'users', 'userA'), { displayName: 'Updated A', updatedAt: 2000 })
    );
  });

  it('allows admins with custom claim role=admin to read audit logs and private records', async () => {
    const adminDb = testEnv.authenticatedContext('admin1', { role: 'admin' }).firestore();
    await assertSucceeds(getDoc(doc(adminDb, 'auditLogs', 'log1')));
    await assertSucceeds(getDoc(doc(adminDb, 'bookings', 'bookB')));
    await assertSucceeds(getDoc(doc(adminDb, 'events', 'evDraft')));
  });
});

