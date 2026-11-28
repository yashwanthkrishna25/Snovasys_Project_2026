import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import {
  computeAvailableSeats,
  expireStaleHolds,
  reconcileEventInventoryTx,
  runSerializableTransaction,
} from '../inventory/inventoryService';
import { requireAuth, requireRole } from '../middleware/auth';
import { createUserNotification, writeAuditLog } from '../utils/audit';
import { fail } from '../utils/errors';
import { db } from '../utils/firebase';

export const getAdminDashboard = onCall(async (request) => {
  await requireRole(request, ['admin']);

  await expireStaleHolds(undefined, 150);

  const [usersSnap, eventsSnap, bookingsSnap, holdsSnap, auditSnap, paymentsSnap] =
    await Promise.all([
      db.collection('users').get(),
      db.collection('events').get(),
      db.collection('bookings').orderBy('createdAt', 'desc').limit(200).get(),
      db.collection('holds').orderBy('createdAt', 'desc').limit(200).get(),
      db.collection('auditLogs').orderBy('timestamp', 'desc').limit(40).get(),
      db.collection('payments').orderBy('createdAt', 'desc').limit(200).get(),
    ]);

  const users = usersSnap.docs.map((d) => d.data());
  const events = eventsSnap.docs.map((d) => d.data());
  const bookings = bookingsSnap.docs.map((d) => d.data());
  const holds = holdsSnap.docs.map((d) => d.data());
  const recentAuditLogs = auditSnap.docs.map((d) => d.data());
  const payments = paymentsSnap.docs.map((d) => d.data());

  let totalCapacity = 0;
  let activeHeldSeats = 0;
  let confirmedSeats = 0;
  let availableSeats = 0;
  let publishedEvents = 0;

  const categoryMap = new Map<string, { category: string; count: number; seatsBooked: number }>();
  const inventoryExceptions: Array<Record<string, unknown>> = [];

  for (const ev of events) {
    const cap = Number(ev.capacity ?? 0);
    const held = Number(ev.activeHeldSeats ?? 0);
    const conf = Number(ev.confirmedSeats ?? 0);
    const avail = Number(ev.availableSeats ?? 0);
    const calculated = computeAvailableSeats(cap, held, conf);

    totalCapacity += cap;
    activeHeldSeats += held;
    confirmedSeats += conf;
    availableSeats += avail;
    if (ev.status === 'published') publishedEvents += 1;

    const cat = String(ev.category ?? 'Other');
    const prev = categoryMap.get(cat) ?? { category: cat, count: 0, seatsBooked: 0 };
    prev.count += 1;
    prev.seatsBooked += conf;
    categoryMap.set(cat, prev);

    if (avail !== calculated) {
      inventoryExceptions.push({
        eventId: ev.eventId,
        title: ev.title,
        status: ev.status,
        capacity: cap,
        activeHeldSeats: held,
        confirmedSeats: conf,
        storedAvailableSeats: avail,
        calculatedAvailableSeats: calculated,
        reconciled: false,
        discrepancy: avail - calculated,
      });
    }
  }

  const totalRevenue = payments
    .filter((p) => p.status === 'paid')
    .reduce((s, p) => s + Number(p.amount ?? 0), 0);
  const refundedRevenue = payments
    .filter((p) => p.status === 'refunded')
    .reduce((s, p) => s + Number(p.amount ?? 0), 0);

  return {
    metrics: {
      totalUsers: users.length,
      activeOrganizers: users.filter((u) => u.role === 'organizer' && u.status === 'active').length,
      totalEvents: events.length,
      publishedEvents,
      totalCapacity,
      activeHeldSeats,
      confirmedSeats,
      availableSeats,
      expiredHoldsCount: holds.filter((h) => h.status === 'expired').length,
      cancelledBookingsCount: bookings.filter((b) => b.status === 'cancelled').length,
      totalBookingsCount: bookings.length,
      totalRevenue,
      refundedRevenue,
      paymentsCount: payments.length,
    },
    categoryDistribution: Array.from(categoryMap.values()),
    recentBookings: bookings.slice(0, 15),
    recentEvents: [...events]
      .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0))
      .slice(0, 15),
    recentUsers: [...users]
      .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0))
      .slice(0, 15),
    recentAuditLogs,
    recentPayments: payments.slice(0, 15),
    inventoryExceptions,
  };
});

export const getOrganizerDashboard = onCall(async (request) => {
  const ctx = await requireRole(request, ['organizer', 'admin']);
  const eventsSnap = await db
    .collection('events')
    .where('organizerId', '==', ctx.uid)
    .orderBy('createdAt', 'desc')
    .get();

  const events = eventsSnap.docs.map((d) => d.data());
  const eventIds = events.map((e) => String(e.eventId));

  let bookings: Array<Record<string, unknown>> = [];
  let activeHolds: Array<Record<string, unknown>> = [];
  let payments: Array<Record<string, unknown>> = [];

  // Firestore 'in' supports up to 30 items per batch
  for (let i = 0; i < eventIds.length; i += 30) {
    const chunk = eventIds.slice(i, i + 30);
    const [bSnap, hSnap, pSnap] = await Promise.all([
      db.collection('bookings').where('eventId', 'in', chunk).get(),
      db
        .collection('holds')
        .where('eventId', 'in', chunk)
        .where('status', '==', 'active')
        .get(),
      db.collection('payments').where('eventId', 'in', chunk).get(),
    ]);
    bookings = bookings.concat(bSnap.docs.map((d) => d.data()));
    activeHolds = activeHolds.concat(hSnap.docs.map((d) => d.data()));
    payments = payments.concat(pSnap.docs.map((d) => d.data()));
  }

  bookings.sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
  activeHolds.sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
  payments.sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));

  const grossRevenue = payments
    .filter((p) => p.status === 'paid' || p.status === 'refunded')
    .reduce((s, p) => s + Number(p.amount ?? 0), 0);
  const refundedAmount = payments
    .filter((p) => p.status === 'refunded')
    .reduce((s, p) => s + Number(p.amount ?? 0), 0);

  return {
    metrics: {
      totalEvents: events.length,
      publishedEvents: events.filter((e) => e.status === 'published').length,
      totalCapacity: events.reduce((s, e) => s + Number(e.capacity ?? 0), 0),
      activeHeldSeats: events.reduce((s, e) => s + Number(e.activeHeldSeats ?? 0), 0),
      confirmedSeats: events.reduce((s, e) => s + Number(e.confirmedSeats ?? 0), 0),
      availableSeats: events.reduce((s, e) => s + Number(e.availableSeats ?? 0), 0),
      grossRevenue,
      netRevenue: grossRevenue - refundedAmount,
      refundedAmount,
    },
    events,
    recentBookings: bookings.slice(0, 50),
    activeHolds: activeHolds.slice(0, 50),
    payments: payments.slice(0, 100),
  };
});

export const getAdminUsers = onCall(async (request) => {
  await requireRole(request, ['admin']);
  const snap = await db.collection('users').orderBy('createdAt', 'desc').limit(200).get();
  return { users: snap.docs.map((d) => d.data()) };
});

export const getAdminEvents = onCall(async (request) => {
  await requireRole(request, ['admin']);
  const snap = await db.collection('events').orderBy('createdAt', 'desc').limit(200).get();
  return { events: snap.docs.map((d) => d.data()) };
});

export const getAdminBookings = onCall(async (request) => {
  await requireRole(request, ['admin']);
  const snap = await db.collection('bookings').orderBy('createdAt', 'desc').limit(200).get();
  return { bookings: snap.docs.map((d) => d.data()) };
});

export const getAdminPayments = onCall(async (request) => {
  await requireRole(request, ['admin']);
  const snap = await db.collection('payments').orderBy('createdAt', 'desc').limit(200).get();
  return { payments: snap.docs.map((d) => d.data()) };
});

export const verifyTicketCheckIn = onCall(async (request) => {
  const ctx = await requireRole(request, ['organizer', 'admin']);
  const bookingReference =
    typeof request.data?.bookingReference === 'string'
      ? request.data.bookingReference.trim().toUpperCase()
      : '';
  if (!bookingReference) fail('invalid-argument', 'Booking reference is required.');

  const bSnap = await db
    .collection('bookings')
    .where('bookingReference', '==', bookingReference)
    .limit(1)
    .get();
  if (bSnap.empty) fail('not-found', `No booking found for reference ${bookingReference}.`);

  const bookingRef = bSnap.docs[0].ref;
  const result = await runSerializableTransaction(async (tx) => {
    const snap = await tx.get(bookingRef);
    const booking = snap.data()!;
    const eventSnap = await tx.get(db.collection('events').doc(String(booking.eventId)));
    if (!eventSnap.exists) fail('not-found', 'Associated event not found.');
    const event = eventSnap.data()!;

    if (ctx.role !== 'admin' && event.organizerId !== ctx.uid) {
      fail('permission-denied', 'You can only check in tickets for your own events.');
    }
    if (booking.status !== 'confirmed') {
      fail('failed-precondition', `Ticket cannot be checked in (status: ${booking.status}).`);
    }
    if (booking.checkedInAt) {
      return { booking, alreadyCheckedIn: true };
    }
    const now = Date.now();
    const updated = { ...booking, checkedInAt: now, checkedInBy: ctx.uid };
    tx.update(bookingRef, { checkedInAt: now, checkedInBy: ctx.uid });
    return { booking: updated, alreadyCheckedIn: false };
  });

  if (!result.alreadyCheckedIn) {
    await writeAuditLog({
      action: 'TICKET_CHECK_IN',
      actorId: ctx.uid,
      actorRole: ctx.role,
      resourceType: 'booking',
      resourceId: bookingRef.id,
      metadata: { bookingReference },
    });
  }
  return result;
});

export const broadcastNotification = onCall(async (request) => {
  const adminCtx = await requireRole(request, ['admin']);
  const schema = z.object({
    title: z.string().trim().min(2).max(120),
    message: z.string().trim().min(2).max(500),
    type: z.enum(['info', 'success', 'warning', 'error']).default('info'),
    targetRole: z.enum(['all', 'user', 'organizer']).default('all'),
  });
  const parsed = schema.safeParse(request.data ?? {});
  if (!parsed.success) fail('invalid-argument', 'Invalid broadcast payload.');

  const usersSnap = await db.collection('users').get();
  const targets = usersSnap.docs.filter((d) => {
    const u = d.data();
    if (u.status === 'suspended') return false;
    if (parsed.data.targetRole === 'all') return true;
    return u.role === parsed.data.targetRole;
  });

  await Promise.all(
    targets.map((d) =>
      createUserNotification({
        userId: d.id,
        title: parsed.data.title,
        message: parsed.data.message,
        type: parsed.data.type,
      })
    )
  );

  await writeAuditLog({
    action: 'ADMIN_BROADCAST',
    actorId: adminCtx.uid,
    actorRole: 'admin',
    resourceType: 'notifications',
    resourceId: 'broadcast',
    metadata: { targetRole: parsed.data.targetRole, sentCount: targets.length },
  });
  return { sentCount: targets.length };
});

export const reconcileAllEvents = onCall(async (request) => {
  const ctx = await requireRole(request, ['admin']);
  const applyFix = Boolean(request.data?.applyFix);
  const eventsSnap = await db.collection('events').get();
  const reports = await Promise.all(
    eventsSnap.docs.map((d) =>
      reconcileEventInventoryTx({
        eventId: d.id,
        actorId: ctx.uid,
        actorRole: ctx.role,
        applyFix,
      })
    )
  );
  return { reports };
});

export const chatAssistant = onCall(async (request) => {
  const message = typeof request.data?.message === 'string' ? request.data.message.trim() : '';
  if (!message) fail('invalid-argument', 'Message is required.');
  const eventsSnap = await db
    .collection('events')
    .where('status', '==', 'published')
    .orderBy('eventDate', 'asc')
    .limit(12)
    .get();
  const eventsList = eventsSnap.docs.map((d) => {
    const e = d.data();
    return `${String(e.title)} (${String(e.city)}, ${Number(e.availableSeats ?? 0)} open)`;
  });
  const roleLabel = (request.auth?.token?.role as string) || (request.auth ? 'user' : 'guest');
  const suggestedActions =
    roleLabel === 'admin'
      ? [
          { label: 'Inventory Audit', to: '/admin/inventory' },
          { label: 'Payments Ledger', to: '/admin/payments' },
        ]
      : roleLabel === 'organizer'
        ? [
            { label: 'Create Event', to: '/organizer/events/create' },
            { label: 'Manage Bookings', to: '/organizer/bookings' },
          ]
        : [
            { label: 'Explore Events', to: '/events' },
            { label: 'My Holds', to: '/my-holds' },
          ];
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return {
      model: 'local-fallback',
      suggestedActions,
      reply: `SEATURA Assistant: ${eventsList.length} published event(s) currently live: ${eventsList.join('; ') || 'none yet'}.`,
    };
  }
  const modelsToTry = ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
  let res: Response | null = null;
  for (const m of modelsToTry) {
    const attempt = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: m,
        messages: [
          {
            role: 'system',
            content: `You are SEATURA Concierge for role=${roleLabel}. Live events: ${eventsList.join('; ')}`,
          },
          { role: 'user', content: message },
        ],
        temperature: 0.4,
        max_tokens: 1200,
      }),
    });
    if (attempt.ok) {
      res = attempt;
      break;
    }
  }
  if (!res) {
    return { model: 'fallback', suggestedActions, reply: `Live events: ${eventsList.join('; ')}` };
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string; reasoning?: string } }>;
    model?: string;
  };
  return {
    model: data.model || 'openai/gpt-oss-20b',
    suggestedActions,
    reply:
      data.choices?.[0]?.message?.content?.trim() ||
      data.choices?.[0]?.message?.reasoning?.trim() ||
      'How can I help with SEATURA?',
  };
});

export const getAuditLogs = onCall(async (request) => {
  await requireRole(request, ['admin']);
  const snap = await db.collection('auditLogs').orderBy('timestamp', 'desc').limit(200).get();
  return { logs: snap.docs.map((d) => d.data()) };
});

export const getSystemSettings = onCall(async (request) => {
  await requireRole(request, ['admin']);
  const snap = await db.collection('systemSettings').get();
  return { settings: snap.docs.map((d) => d.data()) };
});

export const updateSystemSetting = onCall(async (request) => {
  const adminCtx = await requireRole(request, ['admin']);
  const schema = z.object({
    key: z.string().trim().min(2).max(64),
    value: z.union([z.string(), z.number(), z.boolean()]),
  });
  const parsed = schema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', 'Invalid setting payload.');
  }

  const now = Date.now();
  await db.collection('systemSettings').doc(parsed.data.key).set({
    key: parsed.data.key,
    value: parsed.data.value,
    updatedAt: now,
  });

  await writeAuditLog({
    action: 'UPDATE_SYSTEM_SETTING',
    actorId: adminCtx.uid,
    actorRole: 'admin',
    resourceType: 'systemSettings',
    resourceId: parsed.data.key,
    metadata: { value: parsed.data.value },
  });

  return { key: parsed.data.key, value: parsed.data.value, updatedAt: now };
});

export const createNotification = onCall(async (request) => {
  await requireRole(request, ['admin']);
  const schema = z.object({
    userId: z.string().min(1),
    title: z.string().trim().min(2).max(120),
    message: z.string().trim().min(2).max(500),
    type: z.enum(['info', 'success', 'warning', 'error']).default('info'),
  });
  const parsed = schema.safeParse(request.data ?? {});
  if (!parsed.success) fail('invalid-argument', 'Invalid notification payload.');

  await createUserNotification(parsed.data);
  return { ok: true };
});

export const markNotificationRead = onCall(async (request) => {
  const ctx = await requireAuth(request);
  const notificationId =
    typeof request.data?.notificationId === 'string' ? request.data.notificationId : '';
  if (!notificationId) fail('invalid-argument', 'notificationId is required.');

  const ref = db.collection('notifications').doc(notificationId);
  const snap = await ref.get();
  if (!snap.exists) fail('not-found', 'Notification not found.');

  if (snap.data()?.userId !== ctx.uid) {
    fail('permission-denied', 'You can only update your own notifications.');
  }

  await ref.update({ read: true });
  return { notificationId, read: true };
});

