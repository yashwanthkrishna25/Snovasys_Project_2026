import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import {
  assertInventoryInvariant,
  computeAvailableSeats,
  expireStaleHolds,
  runSerializableTransaction,
} from '../inventory/inventoryService';
import { requireRole } from '../middleware/auth';
import { writeAuditLog } from '../utils/audit';
import { EVENT_CATEGORIES } from '../utils/constants';
import { fail } from '../utils/errors';
import { db } from '../utils/firebase';

const imageStringSchema = z
  .string()
  .trim()
  .max(650000)
  .refine(
    (v) => v.startsWith('https://') || v.startsWith('http://') || v.startsWith('data:image/'),
    'Must be an image URL or uploaded image'
  );

const eventPayloadSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(20).max(3000),
  category: z.enum(EVENT_CATEGORIES),
  coverImage: imageStringSchema,
  gallery: z.array(imageStringSchema).optional().default([]),
  venue: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  country: z.string().trim().min(2).max(80),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  pricePerSeat: z.number().min(0).max(500000).optional().default(499),
  currency: z.enum(['INR', 'USD', 'EUR']).optional().default('INR'),
  highlights: z.array(z.string().trim().max(120)).optional().default([]),
  capacity: z.number().int().min(1).max(100000),
  bookingClosesAt: z.number().int().nullable().optional().default(null),
  status: z.enum(['draft', 'published', 'closed']).optional().default('published'),
});

const updateEventSchema = eventPayloadSchema.partial().extend({
  eventId: z.string().min(1),
});

function toSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export const createEvent = onCall(async (request) => {
  const ctx = await requireRole(request, ['organizer', 'admin']);
  const parsed = eventPayloadSchema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid event payload.');
  }

  const data = parsed.data;
  const eventRef = db.collection('events').doc();
  const now = Date.now();

  const eventDoc = {
    eventId: eventRef.id,
    title: data.title,
    slug: `${toSlug(data.title)}-${eventRef.id.slice(0, 6)}`,
    description: data.description,
    category: data.category,
    coverImage: data.coverImage,
    gallery: data.gallery,
    organizerId: ctx.uid,
    organizerName: ctx.displayName,
    venue: data.venue,
    city: data.city,
    country: data.country,
    eventDate: data.eventDate,
    startTime: data.startTime,
    endTime: data.endTime,
    pricePerSeat: data.pricePerSeat,
    currency: data.currency,
    highlights: data.highlights,
    capacity: data.capacity,
    activeHeldSeats: 0,
    confirmedSeats: 0,
    availableSeats: data.capacity,
    heldSeatIds: [],
    confirmedSeatIds: [],
    bookingClosesAt: data.bookingClosesAt ?? null,
    status: data.status,
    createdAt: now,
    updatedAt: now,
  };

  await eventRef.set(eventDoc);

  await writeAuditLog({
    action: 'CREATE_EVENT',
    actorId: ctx.uid,
    actorRole: ctx.role,
    resourceType: 'event',
    resourceId: eventRef.id,
    metadata: { title: data.title, capacity: data.capacity, status: data.status },
  });

  return { event: eventDoc };
});

export const updateEvent = onCall(async (request) => {
  const ctx = await requireRole(request, ['organizer', 'admin']);
  const parsed = updateEventSchema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid event update payload.');
  }

  const { eventId, ...updates } = parsed.data;

  const updatedEvent = await runSerializableTransaction(async (tx) => {
    const eventRef = db.collection('events').doc(eventId);
    const snap = await tx.get(eventRef);
    if (!snap.exists) {
      fail('not-found', 'Event not found.');
    }

    const current = snap.data()!;
    if (ctx.role !== 'admin' && current.organizerId !== ctx.uid) {
      fail('permission-denied', 'Organizers can only modify their own events.');
    }

    const activeHeldSeats = Number(current.activeHeldSeats ?? 0);
    const confirmedSeats = Number(current.confirmedSeats ?? 0);
    const newCapacity =
      updates.capacity !== undefined ? Number(updates.capacity) : Number(current.capacity);

    if (newCapacity < activeHeldSeats + confirmedSeats) {
      fail(
        'failed-precondition',
        `Capacity cannot be reduced below committed inventory (${activeHeldSeats + confirmedSeats} seats).`
      );
    }

    const newAvailableSeats = computeAvailableSeats(newCapacity, activeHeldSeats, confirmedSeats);
    assertInventoryInvariant(newCapacity, activeHeldSeats, confirmedSeats);

    const nextDoc = {
      ...current,
      ...updates,
      capacity: newCapacity,
      availableSeats: newAvailableSeats,
      updatedAt: Date.now(),
    };

    tx.update(eventRef, {
      ...updates,
      capacity: newCapacity,
      availableSeats: newAvailableSeats,
      updatedAt: nextDoc.updatedAt,
    });

    return nextDoc;
  });

  await writeAuditLog({
    action: 'UPDATE_EVENT',
    actorId: ctx.uid,
    actorRole: ctx.role,
    resourceType: 'event',
    resourceId: eventId,
    metadata: { updatedFields: Object.keys(updates) },
  });

  return { event: updatedEvent };
});

async function setEventStatus(
  eventId: string,
  nextStatus: 'published' | 'draft' | 'closed' | 'archived' | 'cancelled',
  actorId: string,
  actorRole: 'organizer' | 'admin'
) {
  const updated = await runSerializableTransaction(async (tx) => {
    const eventRef = db.collection('events').doc(eventId);
    const snap = await tx.get(eventRef);
    if (!snap.exists) fail('not-found', 'Event not found.');

    const current = snap.data()!;
    if (actorRole !== 'admin' && current.organizerId !== actorId) {
      fail('permission-denied', 'You can only manage your own events.');
    }

    const now = Date.now();
    tx.update(eventRef, { status: nextStatus, updatedAt: now });
    return { ...current, status: nextStatus, updatedAt: now };
  });

  await writeAuditLog({
    action: `EVENT_STATUS_${nextStatus.toUpperCase()}`,
    actorId,
    actorRole,
    resourceType: 'event',
    resourceId: eventId,
    metadata: { status: nextStatus },
  });

  return updated;
}

export const publishEvent = onCall(async (request) => {
  const ctx = await requireRole(request, ['organizer', 'admin']);
  const schema = z.object({
    eventId: z.string().min(1),
    published: z.boolean().optional().default(true),
    status: z.enum(['published', 'draft', 'closed', 'archived']).optional(),
  });
  const parsed = schema.safeParse(request.data ?? {});
  if (!parsed.success) fail('invalid-argument', 'Valid eventId is required.');

  const resolvedStatus =
    parsed.data.status ?? (parsed.data.published ? 'published' : 'draft');

  const event = await setEventStatus(
    parsed.data.eventId,
    resolvedStatus,
    ctx.uid,
    ctx.role as 'organizer' | 'admin'
  );
  return { event };
});

export const archiveEvent = onCall(async (request) => {
  const ctx = await requireRole(request, ['organizer', 'admin']);
  const schema = z.object({ eventId: z.string().min(1) });
  const parsed = schema.safeParse(request.data ?? {});
  if (!parsed.success) fail('invalid-argument', 'Valid eventId is required.');

  const event = await setEventStatus(
    parsed.data.eventId,
    'archived',
    ctx.uid,
    ctx.role as 'organizer' | 'admin'
  );
  return { event };
});

export const listEvents = onCall(async (request) => {
  const category = typeof request.data?.category === 'string' ? request.data.category : undefined;
  let query = db.collection('events').where('status', '==', 'published');
  if (category && category !== 'All') {
    query = query.where('category', '==', category);
  }
  const snap = await query.orderBy('eventDate', 'asc').limit(100).get();
  return { events: snap.docs.map((d) => d.data()) };
});

export const getEventDetails = onCall(async (request) => {
  const eventId = typeof request.data?.eventId === 'string' ? request.data.eventId : '';
  if (!eventId) fail('invalid-argument', 'eventId is required.');

  await expireStaleHolds(eventId, 100);
  const eventRef = db.collection('events').doc(eventId);
  const snap = await eventRef.get();
  if (!snap.exists) fail('not-found', 'Event not found.');

  let event = snap.data()!;
  if (
    event.status === 'published' &&
    event.bookingClosesAt &&
    Date.now() >= Number(event.bookingClosesAt)
  ) {
    const now = Date.now();
    await eventRef.update({ status: 'closed', updatedAt: now });
    event = { ...event, status: 'closed', updatedAt: now };
  }

  if (event.status !== 'published' && event.status !== 'closed') {
    const uid = request.auth?.uid;
    const role = request.auth?.token.role;
    if (uid !== event.organizerId && role !== 'admin') {
      fail('permission-denied', 'This event is not published.');
    }
  }

  return { event };
});

export const getLiveAvailability = onCall(async (request) => {
  const eventId = typeof request.data?.eventId === 'string' ? request.data.eventId : '';
  if (!eventId) fail('invalid-argument', 'eventId is required.');

  const expiry = await expireStaleHolds(eventId, 100);
  const eventRef = db.collection('events').doc(eventId);
  const snap = await eventRef.get();
  if (!snap.exists) fail('not-found', 'Event not found.');

  const e = snap.data()!;
  let status = String(e.status ?? 'published');
  if (
    status === 'published' &&
    e.bookingClosesAt &&
    Date.now() >= Number(e.bookingClosesAt)
  ) {
    status = 'closed';
    await eventRef.update({ status: 'closed', updatedAt: Date.now() });
  }
  const capacity = Number(e.capacity);
  const activeHeldSeats = Number(e.activeHeldSeats ?? 0);
  const confirmedSeats = Number(e.confirmedSeats ?? 0);

  return {
    eventId,
    status,
    capacity,
    activeHeldSeats,
    confirmedSeats,
    availableSeats: computeAvailableSeats(capacity, activeHeldSeats, confirmedSeats),
    expiredCleaned: expiry.expiredCount,
    serverTime: Date.now(),
  };
});

