import type { DecodedIdToken } from 'firebase-admin/auth';
import { z } from 'zod';
import { fail } from './errors.js';
import { adminAuth, adminDb } from './firebaseAdmin.js';
import {
  assertInventoryInvariant,
  cancelBookingTx,
  cancelHoldTx,
  computeAvailableSeats,
  confirmHoldTx,
  createHoldTx,
  createUserNotification,
  EVENT_CATEGORIES,
  expireStaleHoldsBatch,
  reconcileEventInventoryTx,
  runSerializableTransaction,
  writeAuditLog,
  type UserRole,
} from './inventoryService.js';

export interface AuthContext {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  emailVerified: boolean;
}

async function resolveOptionalToken(authHeader?: string): Promise<DecodedIdToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    fail('unauthenticated', 'Invalid or expired authentication token.');
  }
}

async function requireAuth(authHeader?: string): Promise<AuthContext> {
  const decoded = await resolveOptionalToken(authHeader);
  if (!decoded?.uid) {
    fail('unauthenticated', 'Authentication is required to perform this action.');
  }

  const uid = decoded.uid;
  const userSnap = await adminDb.collection('users').doc(uid).get();
  const tokenRole = decoded.role as UserRole | undefined;

  if (!userSnap.exists) {
    const fallbackRole: UserRole =
      tokenRole === 'admin' || tokenRole === 'organizer' ? tokenRole : 'user';
    return {
      uid,
      email: decoded.email || '',
      displayName: (decoded.name as string) || 'Guest',
      role: fallbackRole,
      emailVerified: Boolean(decoded.email_verified),
    };
  }

  const data = userSnap.data()!;
  if (data.status === 'suspended') {
    fail('permission-denied', 'Your account has been suspended. Please contact support.');
  }

  const effectiveRole: UserRole =
    tokenRole === 'admin' || data.role === 'admin'
      ? tokenRole === 'admin'
        ? 'admin'
        : 'user'
      : tokenRole === 'organizer' || data.role === 'organizer'
        ? 'organizer'
        : 'user';

  return {
    uid,
    email: (data.email as string) || decoded.email || '',
    displayName: (data.displayName as string) || 'Guest',
    role: effectiveRole,
    emailVerified: Boolean(decoded.email_verified ?? data.emailVerified),
  };
}

async function requireRole(authHeader: string | undefined, allowedRoles: UserRole[]) {
  const ctx = await requireAuth(authHeader);
  if (!allowedRoles.includes(ctx.role)) {
    fail('permission-denied', 'You do not have permission to perform this action.');
  }
  return ctx;
}

function toSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

const imageStringSchema = z
  .string()
  .trim()
  .max(650000, 'Image payload is too large (keep under 500KB)')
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

const STARTER_CATALOG_EVENTS = [
  {
    eventId: 'hyderabad-indie-symphony',
    title: 'Hyderabad Indie Symphony Night',
    category: 'Music',
    coverImage: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=85',
    description: 'An intimate evening at Shilpakala Vedika blending chamber orchestra arrangements with architectural light projection and terraced Dolby acoustics.',
    venue: 'Shilpakala Vedika',
    city: 'Hyderabad',
    country: 'India',
    eventDate: '2026-12-16',
    startTime: '19:30',
    endTime: '22:00',
    pricePerSeat: 799,
    currency: 'INR',
    capacity: 120,
    highlights: ['Dolby Acoustic Hall', 'First-Person 3D Seat Preview', 'Instant QR Entry'],
  },
  {
    eventId: 'hyderabad-cloud-concurrency-conf',
    title: 'Hyderabad Distributed Systems & AI Conf',
    category: 'Technology',
    coverImage: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1400&q=85',
    description: 'Full-day engineering summit in HITEC City covering serialized transactions, idempotent APIs, LLM agents, and zero-oversell booking pipelines.',
    venue: 'HICC Novotel Arena',
    city: 'Hyderabad',
    country: 'India',
    eventDate: '2026-12-21',
    startTime: '09:30',
    endTime: '17:30',
    pricePerSeat: 1299,
    currency: 'INR',
    capacity: 120,
    highlights: ['Main Keynote Stage', 'Certificate & Lunch Included', 'Live Architecture Lab'],
  },
  {
    eventId: 'symphony-under-the-stars',
    title: 'Symphony Under The Stars',
    category: 'Music',
    coverImage: 'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1400&q=85',
    description: 'Open-air string ensemble performing contemporary orchestral scores under architectural pavilion lighting in Bengaluru.',
    venue: 'Chowdiah Memorial Hall',
    city: 'Bengaluru',
    country: 'India',
    eventDate: '2026-12-18',
    startTime: '19:00',
    endTime: '21:30',
    pricePerSeat: 999,
    currency: 'INR',
    capacity: 112,
    highlights: ['360 Sound Field', 'Center Tiered Auditorium', 'Valet & Lounge'],
  },
  {
    eventId: 'bengaluru-3d-web-workshop',
    title: 'Interactive WebGL & Three.js Masterclass',
    category: 'Workshops',
    coverImage: 'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1400&q=85',
    description: 'Hands-on seat-limited engineering lab building real-time 3D auditorium maps and interactive cinema camera rigs in React.',
    venue: 'Indiranagar Design Hub',
    city: 'Bengaluru',
    country: 'India',
    eventDate: '2026-12-24',
    startTime: '10:30',
    endTime: '16:30',
    pricePerSeat: 599,
    currency: 'INR',
    capacity: 60,
    highlights: ['Live Code Review', '42 Seat Lab Bowl', 'Starter Templates'],
  },
  {
    eventId: 'mumbai-midnight-jazz',
    title: 'Mumbai Velvet Jazz & Noir Screening',
    category: 'Entertainment',
    coverImage: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1400&q=85',
    description: 'Live brass quartet followed by a restored 4K cinema screening inside Mumbai’s art-deco amphitheater.',
    venue: 'Royal Opera House',
    city: 'Mumbai',
    country: 'India',
    eventDate: '2026-12-26',
    startTime: '20:00',
    endTime: '23:00',
    pricePerSeat: 1499,
    currency: 'INR',
    capacity: 98,
    highlights: ['Heritage Balcony', 'Live Quartet Set', '4K Projection'],
  },
  {
    eventId: 'pune-editorial-ui-workshop',
    title: 'Editorial UI & Motion Architecture Workshop',
    category: 'Workshops',
    coverImage: 'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1400&q=85',
    description: 'Compact design-engineering sprint covering editorial typography, accessible dark themes, and high-trust checkout UX.',
    venue: 'Koregaon Park Studio',
    city: 'Pune',
    country: 'India',
    eventDate: '2026-12-29',
    startTime: '11:00',
    endTime: '16:00',
    pricePerSeat: 499,
    currency: 'INR',
    capacity: 42,
    highlights: ['Small Cohort (42 Seats)', 'Live Figma-to-Code Critique'],
  },
  {
    eventId: 'delhi-grand-orchestra-gala',
    title: 'New Delhi Winter Cultural Gala',
    category: 'Art and Culture',
    coverImage: 'https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?auto=format&fit=crop&w=1400&q=85',
    description: 'Grand symphonic theater showcase bringing together classical instrumentation, spotlight choreography, and tiered auditorium seating.',
    venue: 'Siri Fort Auditorium',
    city: 'Delhi',
    country: 'India',
    eventDate: '2027-01-04',
    startTime: '18:30',
    endTime: '21:15',
    pricePerSeat: 899,
    currency: 'INR',
    capacity: 112,
    highlights: ['Grand Main Bowl', 'VIP Acoustic Tier', 'QR Pass Fast Track'],
  },
  {
    eventId: 'hyderabad-express-charter',
    title: 'Hyderabad Business Leaders Summit',
    category: 'Business',
    coverImage: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1400&q=85',
    description: 'Executive founder & leadership forum at Jubilee Hills featuring interactive seat selection, live Q&A, and instant QR entry.',
    venue: 'Jubilee Hills Convention Hall',
    city: 'Hyderabad',
    country: 'India',
    eventDate: '2027-01-09',
    startTime: '09:30',
    endTime: '16:30',
    pricePerSeat: 650,
    currency: 'INR',
    capacity: 60,
    highlights: ['Executive Tier Seating', 'Networking Lounge', 'QR Entry Pass'],
  },
];

let starterCatalogChecked = false;
let adminAccountVerified = false;

async function ensureAdminYashAccount(): Promise<void> {
  if (adminAccountVerified) return;
  const adminEmail = 'yash@seatura.admin';
  const adminPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD || 'yash@1234';
  try {
    let userRecord;
    try {
      userRecord = await adminAuth.getUserByEmail(adminEmail);
    } catch {
      userRecord = await adminAuth.createUser({
        email: adminEmail,
        password: adminPassword,
        displayName: 'Yash',
        emailVerified: true,
      });
    }
    if (userRecord.customClaims?.role !== 'admin') {
      await adminAuth.setCustomUserClaims(userRecord.uid, {
        ...(userRecord.customClaims ?? {}),
        role: 'admin',
      });
    }
    const now = Date.now();
    await adminDb
      .collection('users')
      .doc(userRecord.uid)
      .set(
        {
          uid: userRecord.uid,
          displayName: 'Yash',
          email: adminEmail,
          photoURL: null,
          role: 'admin',
          status: 'active',
          emailVerified: true,
          savedEventIds: [],
          updatedAt: now,
          createdAt: now,
        },
        { merge: true }
      );
    adminAccountVerified = true;
  } catch (err) {
    console.error('[ensureAdminYashAccount]', err);
  }
}

async function ensureStarterCatalogOnce(): Promise<number> {
  await ensureAdminYashAccount();
  if (starterCatalogChecked) return 0;

  const existingSnap = await adminDb.collection('events').limit(1).get();
  if (!existingSnap.empty) {
    starterCatalogChecked = true;
    return 0;
  }

  const markerRef = adminDb.collection('system').doc('starterCatalog');
  const markerSnap = await markerRef.get();
  if (markerSnap.exists) {
    starterCatalogChecked = true;
    return 0;
  }

  const now = Date.now();
  const batch = adminDb.batch();
  for (const item of STARTER_CATALOG_EVENTS) {
    const ref = adminDb.collection('events').doc(item.eventId);
    batch.set(ref, {
      ...item,
      slug: item.eventId,
      gallery: [item.coverImage],
      organizerId: 'starter-studio',
      organizerName: 'SEATURA Curated Productions',
      activeHeldSeats: 0,
      confirmedSeats: 0,
      availableSeats: item.capacity,
      heldSeatIds: [],
      confirmedSeatIds: [],
      bookingClosesAt: null,
      status: 'published',
      createdAt: now,
      updatedAt: now,
    });
  }
  batch.set(markerRef, { seededAt: now, count: STARTER_CATALOG_EVENTS.length });
  await batch.commit();
  starterCatalogChecked = true;
  return STARTER_CATALOG_EVENTS.length;
}

async function runGroqAssistant(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  roleLabel: 'guest' | UserRole;
  uid: string | null;
  currentPath?: string;
}): Promise<{
  reply: string;
  model: string;
  suggestedActions: Array<{ label: string; to: string }>;
}> {
  await ensureStarterCatalogOnce();
  // Fetch live safe published events summary without requiring composite index
  const eventsSnap = await adminDb
    .collection('events')
    .where('status', '==', 'published')
    .limit(20)
    .get();
  const sortedDocs = [...eventsSnap.docs].sort((a, b) =>
    String(a.data().eventDate ?? '').localeCompare(String(b.data().eventDate ?? ''))
  );
  const eventsList = sortedDocs.map((d) => {
    const e = d.data();
    return `${String(e.title)} | ${String(e.category)} | ${String(e.city)}, ${String(
      e.venue
    )} | ${String(e.eventDate)} ${String(e.startTime)} | Price: ${String(
      e.currency ?? 'INR'
    )} ${Number(e.pricePerSeat ?? 0)} | Open seats: ${Number(e.availableSeats ?? 0)}/${Number(
      e.capacity ?? 0
    )}`;
  });

  const citiesInDb = Array.from(
    new Set(eventsSnap.docs.map((d) => String(d.data().city ?? '')).filter(Boolean))
  );

  let roleStats = 'Role: Public Guest (not signed in).';
  if (params.uid && params.roleLabel === 'user') {
    const [holdsSnap, bookingsSnap] = await Promise.all([
      adminDb
        .collection('holds')
        .where('userId', '==', params.uid)
        .where('status', '==', 'active')
        .get(),
      adminDb.collection('bookings').where('userId', '==', params.uid).get(),
    ]);
    roleStats = `Role: Authenticated Attendee. Active holds: ${holdsSnap.size}. Total bookings: ${bookingsSnap.size}.`;
  } else if (params.uid && params.roleLabel === 'organizer') {
    const orgEventsSnap = await adminDb
      .collection('events')
      .where('organizerId', '==', params.uid)
      .get();
    const totalSeats = orgEventsSnap.docs.reduce((s, d) => s + Number(d.data().capacity ?? 0), 0);
    const confirmed = orgEventsSnap.docs.reduce(
      (s, d) => s + Number(d.data().confirmedSeats ?? 0),
      0
    );
    roleStats = `Role: Event Organizer. Managed events: ${orgEventsSnap.size}. Confirmed seats across events: ${confirmed}/${totalSeats}.`;
  } else if (params.uid && params.roleLabel === 'admin') {
    const [uSnap, eSnap, bSnap, pSnap] = await Promise.all([
      adminDb.collection('users').get(),
      adminDb.collection('events').get(),
      adminDb.collection('bookings').get(),
      adminDb.collection('payments').get(),
    ]);
    roleStats = `Role: Platform Administrator (full access). Users: ${uSnap.size}, Events: ${eSnap.size}, Bookings: ${bSnap.size}, Payments: ${pSnap.size}.`;
  }

  // Deterministic role & query-aware navigation chips
  const suggestedActions: Array<{ label: string; to: string }> = [];
  const lower = params.message.toLowerCase();
  for (const c of citiesInDb) {
    if (lower.includes(c.toLowerCase())) {
      suggestedActions.push({ label: `Explore ${c} Events`, to: `/events?location=${encodeURIComponent(c)}` });
    }
  }
  if (params.roleLabel === 'admin') {
    suggestedActions.push(
      { label: 'Inventory Reconciliation', to: '/admin/inventory' },
      { label: 'Payments Ledger', to: '/admin/payments' }
    );
  } else if (params.roleLabel === 'organizer') {
    suggestedActions.push(
      { label: 'Create Event', to: '/organizer/events/create' },
      { label: 'Organizer Payments', to: '/organizer/payments' }
    );
  } else if (params.roleLabel === 'user') {
    suggestedActions.push(
      { label: 'Active Holds', to: '/my-holds' },
      { label: 'My Bookings', to: '/my-bookings' }
    );
  } else {
    suggestedActions.push(
      { label: 'Browse All Events', to: '/events' },
      { label: 'Sign In / Sign Up', to: '/register' }
    );
  }
  const dedupedActions = suggestedActions.slice(0, 3);

  const systemPrompt = [
    'You are SEATURA Concierge, the intelligent AI assistant inside the SEATURA 3D Event Discovery & Concurrency-Safe Booking Platform.',
    roleStats,
    params.currentPath ? `Current page: ${params.currentPath}` : '',
    'Platform guarantees: (G1) Zero overselling via serialized Firestore transactions on events/{eventId}, (G2) 120-second temporary holds with auto-expiration & lazy cleanup, (G3) Idempotent confirmation via deterministic sha256 idempotencyKeys, (G4) Server-side ownership & RBAC checks, (G5) Exact inventory reconciliation available = capacity - activeHeldSeats - confirmedSeats.',
    'Checkout supports UPI/QR Code, Credit/Debit Card, and NetBanking simulated payments (or Free tickets), generating a Gate Entry QR pass.',
    'Organizers can upload cover photos, set prices, manage bookings, verify attendee QR/booking codes at check-in, and inspect payments.',
    'Admins manage all users/organizers, events, bookings, payment ledgers, inventory reconciliation, broadcast notifications, audit logs, and global settings.',
    'Currently published live events:',
    eventsList.length > 0 ? eventsList.join('\n') : 'No published events yet.',
    'Give concise, clear, step-by-step guidance tailored to the user’s exact role. If they ask about events in a city (e.g. Hyderabad, Bengaluru, Mumbai), list matching published events from above. Never invent fake events or expose user IDs.',
  ]
    .filter(Boolean)
    .join('\n');

  const apiKey = (process.env.GROQ_API_KEY || process.env.VITE_GROQ_API_KEY || '').trim();
  if (!apiKey) {
    return {
      model: 'local-fallback',
      suggestedActions: dedupedActions,
      reply: `SEATURA Assistant (${params.roleLabel.toUpperCase()} mode): I found ${
        eventsList.length
      } live published event(s). You can filter by city on /events (e.g., /events?location=Hyderabad), reserve seats for a 120-second hold, and confirm using QR/UPI or Card checkout.`,
    };
  }

  const messages = [
    { role: 'system', content: systemPrompt },
    ...params.history.slice(-8),
    { role: 'user', content: params.message },
  ];

  const candidateModels = [
    'openai/gpt-oss-20b',
    'qwen/qwen3.8-27b',
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
    'openai/gpt-oss-120b',
  ];

  async function callGroqModel(modelId: string) {
    return fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelId,
        messages,
        temperature: 0.4,
        max_tokens: 1200,
      }),
    });
  }

  let response: Response | null = null;
  let lastStatus = 500;
  for (const modelId of candidateModels) {
    const attempt = await callGroqModel(modelId);
    if (attempt.ok) {
      response = attempt;
      break;
    }
    lastStatus = attempt.status;
    if (attempt.status !== 404 && attempt.status !== 400) break;
  }

  // Final dynamic discovery fallback against /openai/v1/models
  if (!response) {
    try {
      const mRes = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (mRes.ok) {
        const mData = (await mRes.json()) as { data?: Array<{ id?: string }> };
        const dynamicModel = (mData.data || [])
          .map((d) => String(d.id || ''))
          .find(
            (id) =>
              id &&
              !id.includes('whisper') &&
              !id.includes('orpheus') &&
              !id.includes('prompt-guard') &&
              !id.includes('safeguard')
          );
        if (dynamicModel) {
          const retry = await callGroqModel(dynamicModel);
          if (retry.ok) response = retry;
          else lastStatus = retry.status;
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  if (!response) {
    return {
      model: 'fallback',
      suggestedActions: dedupedActions,
      reply: `Groq assistant is temporarily busy (${lastStatus}), but ${eventsList.length} live event(s) are available right now! Use the quick links below to browse Hyderabad events, holds, or bookings.`,
    };
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string; reasoning?: string } }>;
    model?: string;
  };
  const replyText =
    payload.choices?.[0]?.message?.content?.trim() ||
    payload.choices?.[0]?.message?.reasoning?.trim() ||
    'How can I help with your SEATURA reservations today?';
  return {
    model: payload.model || 'openai/gpt-oss-20b',
    suggestedActions: dedupedActions,
    reply: replyText,
  };
}

export async function dispatchRpc(
  fnName: string,
  rawData: unknown,
  authHeader?: string
): Promise<unknown> {
  const data = (rawData && typeof rawData === 'object' ? rawData : {}) as Record<string, unknown>;

  switch (fnName) {
    case 'registerUserProfile': {
      const decoded = await resolveOptionalToken(authHeader);
      if (!decoded?.uid) fail('unauthenticated', 'Authentication required.');
      const parsed = z
        .object({
          displayName: z.string().trim().min(2).max(80),
          photoURL: z.string().trim().nullable().optional(),
          // Strictly allow ONLY 'user' or 'organizer' on self-registration — never 'admin'
          requestedRole: z.enum(['user', 'organizer']).optional().default('user'),
        })
        .safeParse(data);
      if (!parsed.success) {
        fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid profile payload.');
      }

      const uid = decoded.uid;
      const userRef = adminDb.collection('users').doc(uid);
      const existing = await userRef.get();
      if (existing.exists) {
        const existingData = existing.data()!;
        const recentlyCreated = Date.now() - Number(existingData.createdAt ?? 0) < 120_000;
        if (
          parsed.data.requestedRole === 'organizer' &&
          existingData.role === 'user' &&
          recentlyCreated
        ) {
          const userRec = await adminAuth.getUser(uid);
          await adminAuth.setCustomUserClaims(uid, {
            ...(userRec.customClaims ?? {}),
            role: 'organizer',
          });
          await userRef.update({
            role: 'organizer',
            displayName: parsed.data.displayName || existingData.displayName,
            updatedAt: Date.now(),
          });
          const refreshed = (await userRef.get()).data();
          return { profile: refreshed };
        }
        return { profile: existingData };
      }

      const assignedRole: UserRole = parsed.data.requestedRole === 'organizer' ? 'organizer' : 'user';
      const now = Date.now();
      const profile = {
        uid,
        displayName: parsed.data.displayName,
        email: decoded.email || '',
        photoURL: parsed.data.photoURL ?? null,
        role: assignedRole,
        status: 'active',
        emailVerified: Boolean(decoded.email_verified),
        savedEventIds: [],
        preferences: {
          defaultCity: '',
          phone: '',
          organizationBio: '',
          emailNotifications: true,
          holdReminders: true,
        },
        createdAt: now,
        updatedAt: now,
      };
      await userRef.set(profile);
      const userRec = await adminAuth.getUser(uid);
      if (!userRec.customClaims?.role) {
        await adminAuth.setCustomUserClaims(uid, {
          ...(userRec.customClaims ?? {}),
          role: assignedRole,
        });
      }
      await writeAuditLog({
        action: 'USER_REGISTERED',
        actorId: uid,
        actorRole: assignedRole,
        resourceType: 'user',
        resourceId: uid,
        metadata: { email: profile.email, role: assignedRole },
      });
      return { profile };
    }

    case 'toggleSavedEvent': {
      const ctx = await requireAuth(authHeader);
      const eventId = typeof data.eventId === 'string' ? data.eventId : '';
      if (!eventId) fail('invalid-argument', 'eventId is required.');
      const userRef = adminDb.collection('users').doc(ctx.uid);
      const snap = await userRef.get();
      const currentSaved = Array.isArray(snap.data()?.savedEventIds)
        ? (snap.data()?.savedEventIds as string[])
        : [];
      const exists = currentSaved.includes(eventId);
      const nextSaved = exists
        ? currentSaved.filter((id) => id !== eventId)
        : [...currentSaved, eventId];
      await userRef.update({ savedEventIds: nextSaved, updatedAt: Date.now() });
      return { savedEventIds: nextSaved, saved: !exists };
    }

    case 'verifyTicketCheckIn': {
      const ctx = await requireRole(authHeader, ['organizer', 'admin']);
      const bookingReference =
        typeof data.bookingReference === 'string' ? data.bookingReference.trim().toUpperCase() : '';
      if (!bookingReference) fail('invalid-argument', 'Booking reference is required.');

      const bSnap = await adminDb
        .collection('bookings')
        .where('bookingReference', '==', bookingReference)
        .limit(1)
        .get();
      if (bSnap.empty) fail('not-found', `No booking found for reference ${bookingReference}.`);

      const bookingRef = bSnap.docs[0].ref;
      const result = await runSerializableTransaction(async (tx) => {
        const snap = await tx.get(bookingRef);
        const booking = snap.data()!;
        const eventSnap = await tx.get(adminDb.collection('events').doc(String(booking.eventId)));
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
    }

    case 'broadcastNotification': {
      const adminCtx = await requireRole(authHeader, ['admin']);
      const parsed = z
        .object({
          title: z.string().trim().min(2).max(120),
          message: z.string().trim().min(2).max(500),
          type: z.enum(['info', 'success', 'warning', 'error']).default('info'),
          targetRole: z.enum(['all', 'user', 'organizer']).default('all'),
        })
        .safeParse(data);
      if (!parsed.success) fail('invalid-argument', 'Invalid broadcast payload.');

      const usersSnap = await adminDb.collection('users').get();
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
    }

    case 'reconcileAllEvents': {
      const ctx = await requireRole(authHeader, ['admin']);
      const applyFix = Boolean(data.applyFix);
      const eventsSnap = await adminDb.collection('events').get();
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
    }

    case 'getUserProfile': {
      const ctx = await requireAuth(authHeader);
      const snap = await adminDb.collection('users').doc(ctx.uid).get();
      if (!snap.exists) fail('not-found', 'User profile not found.');
      return { profile: snap.data() };
    }

    case 'updateUserProfile': {
      const ctx = await requireAuth(authHeader);
      const parsed = z
        .object({
          displayName: z.string().trim().min(2).max(80),
          photoURL: z.string().trim().or(z.literal('')).nullable().optional(),
          preferences: z
            .object({
              defaultCity: z.string().trim().max(60).optional(),
              phone: z.string().trim().max(24).optional(),
              organizationBio: z.string().trim().max(400).optional(),
              emailNotifications: z.boolean().optional(),
              holdReminders: z.boolean().optional(),
            })
            .optional(),
        })
        .safeParse(data);
      if (!parsed.success) fail('invalid-argument', 'Invalid profile update payload.');

      const updateFields: Record<string, unknown> = {
        displayName: parsed.data.displayName,
        photoURL: parsed.data.photoURL ? parsed.data.photoURL : null,
        updatedAt: Date.now(),
      };
      if (parsed.data.preferences) {
        updateFields.preferences = parsed.data.preferences;
      }

      await adminDb.collection('users').doc(ctx.uid).update(updateFields);
      const updated = (await adminDb.collection('users').doc(ctx.uid).get()).data();
      return { profile: updated };
    }

    case 'assignOrganizerRole': {
      const adminCtx = await requireRole(authHeader, ['admin']);
      const parsed = z
        .object({ targetUid: z.string().min(1), role: z.enum(['user', 'organizer']) })
        .safeParse(data);
      if (!parsed.success) fail('invalid-argument', 'Invalid role assignment payload.');

      const { targetUid, role } = parsed.data;
      const userRef = adminDb.collection('users').doc(targetUid);
      const userSnap = await userRef.get();
      if (!userSnap.exists) fail('not-found', 'Target user not found.');
      if (userSnap.data()?.role === 'admin') {
        fail('failed-precondition', 'Cannot modify an administrator role via this endpoint.');
      }

      const userRecord = await adminAuth.getUser(targetUid);
      await adminAuth.setCustomUserClaims(targetUid, {
        ...(userRecord.customClaims ?? {}),
        role,
      });
      await userRef.update({ role, updatedAt: Date.now() });
      await writeAuditLog({
        action: role === 'organizer' ? 'ASSIGN_ORGANIZER_ROLE' : 'REVOKE_ORGANIZER_ROLE',
        actorId: adminCtx.uid,
        actorRole: 'admin',
        resourceType: 'user',
        resourceId: targetUid,
        metadata: { newRole: role },
      });
      return { uid: targetUid, role };
    }

    case 'suspendUser': {
      const adminCtx = await requireRole(authHeader, ['admin']);
      const parsed = z
        .object({ targetUid: z.string().min(1), suspended: z.boolean() })
        .safeParse(data);
      if (!parsed.success) fail('invalid-argument', 'Invalid suspend payload.');

      const { targetUid, suspended } = parsed.data;
      if (targetUid === adminCtx.uid) {
        fail('failed-precondition', 'Administrators cannot suspend their own account.');
      }
      const userRef = adminDb.collection('users').doc(targetUid);
      const userSnap = await userRef.get();
      if (!userSnap.exists) fail('not-found', 'Target user not found.');

      const status = suspended ? 'suspended' : 'active';
      await adminAuth.updateUser(targetUid, { disabled: suspended });
      await userRef.update({ status, updatedAt: Date.now() });
      await writeAuditLog({
        action: suspended ? 'SUSPEND_USER' : 'REACTIVATE_USER',
        actorId: adminCtx.uid,
        actorRole: 'admin',
        resourceType: 'user',
        resourceId: targetUid,
        metadata: { status },
      });
      return { uid: targetUid, status };
    }

    case 'createEvent': {
      const ctx = await requireRole(authHeader, ['organizer', 'admin']);
      const parsed = eventPayloadSchema.safeParse(data);
      if (!parsed.success) {
        fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid event payload.');
      }
      const ev = parsed.data;
      const eventRef = adminDb.collection('events').doc();
      const now = Date.now();
      const eventDoc = {
        eventId: eventRef.id,
        title: ev.title,
        slug: `${toSlug(ev.title)}-${eventRef.id.slice(0, 6)}`,
        description: ev.description,
        category: ev.category,
        coverImage: ev.coverImage,
        gallery: ev.gallery,
        organizerId: ctx.uid,
        organizerName: ctx.displayName,
        venue: ev.venue,
        city: ev.city,
        country: ev.country,
        eventDate: ev.eventDate,
        startTime: ev.startTime,
        endTime: ev.endTime,
        pricePerSeat: ev.pricePerSeat,
        currency: ev.currency,
        highlights: ev.highlights,
        capacity: ev.capacity,
        activeHeldSeats: 0,
        confirmedSeats: 0,
        availableSeats: ev.capacity,
        heldSeatIds: [],
        confirmedSeatIds: [],
        bookingClosesAt: ev.bookingClosesAt ?? null,
        status: ev.status,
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
        metadata: { title: ev.title, capacity: ev.capacity, pricePerSeat: ev.pricePerSeat },
      });
      return { event: eventDoc };
    }

    case 'updateEvent': {
      const ctx = await requireRole(authHeader, ['organizer', 'admin']);
      const parsed = eventPayloadSchema
        .partial()
        .extend({ eventId: z.string().min(1) })
        .safeParse(data);
      if (!parsed.success) fail('invalid-argument', 'Invalid event update payload.');

      const { eventId, ...updates } = parsed.data;
      const updatedEvent = await runSerializableTransaction(async (tx) => {
        const eventRef = adminDb.collection('events').doc(eventId);
        const snap = await tx.get(eventRef);
        if (!snap.exists) fail('not-found', 'Event not found.');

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
    }

    case 'publishEvent':
    case 'archiveEvent': {
      const ctx = await requireRole(authHeader, ['organizer', 'admin']);
      const eventId = typeof data.eventId === 'string' ? data.eventId : '';
      if (!eventId) fail('invalid-argument', 'Valid eventId is required.');
      const requestedStatus =
        data.status === 'closed' || data.status === 'draft' || data.status === 'published' || data.status === 'archived'
          ? (data.status as 'closed' | 'draft' | 'published' | 'archived')
          : null;
      const nextStatus =
        fnName === 'archiveEvent'
          ? 'archived'
          : requestedStatus ?? (data.published === false ? 'draft' : 'published');

      const updated = await runSerializableTransaction(async (tx) => {
        const eventRef = adminDb.collection('events').doc(eventId);
        const snap = await tx.get(eventRef);
        if (!snap.exists) fail('not-found', 'Event not found.');
        const current = snap.data()!;
        if (ctx.role !== 'admin' && current.organizerId !== ctx.uid) {
          fail('permission-denied', 'You can only manage your own events.');
        }
        const now = Date.now();
        tx.update(eventRef, { status: nextStatus, updatedAt: now });
        return { ...current, status: nextStatus, updatedAt: now };
      });
      await writeAuditLog({
        action: `EVENT_STATUS_${nextStatus.toUpperCase()}`,
        actorId: ctx.uid,
        actorRole: ctx.role,
        resourceType: 'event',
        resourceId: eventId,
        metadata: { status: nextStatus },
      });
      return { event: updated };
    }

    case 'ensureAdminAccount': {
      await ensureAdminYashAccount();
      return { ok: true };
    }

    case 'ensureStarterCatalog': {
      const seeded = await ensureStarterCatalogOnce();
      return { seeded };
    }

    case 'listEvents': {
      await ensureStarterCatalogOnce();
      const category = typeof data.category === 'string' ? data.category : undefined;
      let query = adminDb.collection('events').where('status', 'in', ['published', 'closed']);
      if (category && category !== 'All') {
        query = query.where('category', '==', category);
      }
      const snap = await query.limit(100).get();
      const events = snap.docs
        .map((d) => d.data())
        .sort((a, b) => String(a.eventDate ?? '').localeCompare(String(b.eventDate ?? '')));
      return { events };
    }

    case 'getEventDetails': {
      const eventId = typeof data.eventId === 'string' ? data.eventId : '';
      if (!eventId) fail('invalid-argument', 'eventId is required.');
      await expireStaleHoldsBatch(eventId, 100);
      const eventRef = adminDb.collection('events').doc(eventId);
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
        const decoded = await resolveOptionalToken(authHeader);
        if (decoded?.uid !== event.organizerId && decoded?.role !== 'admin') {
          fail('permission-denied', 'This event is not published.');
        }
      }
      return { event };
    }

    case 'getLiveAvailability': {
      const eventId = typeof data.eventId === 'string' ? data.eventId : '';
      if (!eventId) fail('invalid-argument', 'eventId is required.');
      const expiry = await expireStaleHoldsBatch(eventId, 100);
      const eventRef = adminDb.collection('events').doc(eventId);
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
    }

    case 'createHold': {
      const ctx = await requireAuth(authHeader);
      const parsed = z
        .object({
          eventId: z.string().min(1),
          seatCount: z.number().int().min(1).max(500),
          selectedSeats: z.array(z.string().trim().max(12)).max(500).optional(),
        })
        .safeParse(data);
      if (!parsed.success) {
        fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid hold request.');
      }
      const hold = await createHoldTx({
        userId: ctx.uid,
        eventId: parsed.data.eventId,
        seatCount: parsed.data.seatCount,
        selectedSeats: parsed.data.selectedSeats,
      });
      return { hold, serverTime: Date.now() };
    }

    case 'confirmHold': {
      const ctx = await requireAuth(authHeader);
      const parsed = z
        .object({
          holdId: z.string().min(1),
          idempotencyKey: z.string().trim().min(8).max(256),
          paymentMethod: z.enum(['upi_qr', 'card', 'netbanking', 'wallet', 'free']).optional(),
          cardLast4: z.string().trim().max(4).nullable().optional(),
          upiId: z.string().trim().max(80).nullable().optional(),
        })
        .safeParse(data);
      if (!parsed.success) {
        fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid confirmation request.');
      }
      return confirmHoldTx({
        userId: ctx.uid,
        userEmail: ctx.email,
        holdId: parsed.data.holdId,
        idempotencyKey: parsed.data.idempotencyKey,
        paymentMethod: parsed.data.paymentMethod,
        cardLast4: parsed.data.cardLast4,
        upiId: parsed.data.upiId,
      });
    }

    case 'cancelHold': {
      const ctx = await requireAuth(authHeader);
      const holdId = typeof data.holdId === 'string' ? data.holdId : '';
      return cancelHoldTx({ userId: ctx.uid, holdId });
    }

    case 'cancelBooking': {
      const ctx = await requireAuth(authHeader);
      const parsed = z
        .object({ bookingId: z.string().min(1), reason: z.string().trim().max(300).optional() })
        .safeParse(data);
      if (!parsed.success) fail('invalid-argument', 'Invalid cancel booking request.');
      return cancelBookingTx({
        actorId: ctx.uid,
        actorRole: ctx.role,
        bookingId: parsed.data.bookingId,
        reason: parsed.data.reason,
      });
    }

    case 'getMyBookings': {
      const ctx = await requireAuth(authHeader);
      const snap = await adminDb
        .collection('bookings')
        .where('userId', '==', ctx.uid)
        .limit(100)
        .get();
      const bookings = snap.docs
        .map((d) => d.data())
        .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
      return { bookings };
    }

    case 'getMyPayments': {
      const ctx = await requireAuth(authHeader);
      const snap = await adminDb
        .collection('payments')
        .where('userId', '==', ctx.uid)
        .limit(100)
        .get();
      const payments = snap.docs
        .map((d) => d.data())
        .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
      return { payments };
    }

    case 'getMyHolds': {
      const ctx = await requireAuth(authHeader);
      const snap = await adminDb
        .collection('holds')
        .where('userId', '==', ctx.uid)
        .limit(100)
        .get();
      const staleEventIds = new Set<string>();
      const now = Date.now();
      for (const doc of snap.docs) {
        const h = doc.data();
        if (h.status === 'active' && Number(h.expiresAt) <= now) {
          staleEventIds.add(String(h.eventId));
        }
      }
      if (staleEventIds.size > 0) {
        await Promise.all(Array.from(staleEventIds).map((id) => expireStaleHoldsBatch(id, 50)));
        const refreshed = await adminDb
          .collection('holds')
          .where('userId', '==', ctx.uid)
          .limit(100)
          .get();
        const holds = refreshed.docs
          .map((d) => d.data())
          .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
        return { holds, serverTime: Date.now() };
      }
      const holds = snap.docs
        .map((d) => d.data())
        .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
      return { holds, serverTime: Date.now() };
    }

    case 'expireStaleHolds': {
      const ctx = await requireRole(authHeader, ['admin', 'organizer', 'user']);
      const eventId = typeof data.eventId === 'string' ? data.eventId : undefined;
      if (ctx.role !== 'admin' && !eventId) {
        fail('permission-denied', 'eventId is required for non-admin expiry cleanup.');
      }
      const result = await expireStaleHoldsBatch(eventId, 200);
      return { ...result, serverTime: Date.now() };
    }

    case 'reconcileEventInventory': {
      const ctx = await requireRole(authHeader, ['admin']);
      const eventId = typeof data.eventId === 'string' ? data.eventId : '';
      const applyFix = Boolean(data.applyFix);
      if (!eventId) fail('invalid-argument', 'eventId is required.');
      const report = await reconcileEventInventoryTx({
        eventId,
        actorId: ctx.uid,
        actorRole: ctx.role,
        applyFix,
      });
      return { report };
    }

    case 'getAdminDashboard': {
      await requireRole(authHeader, ['admin']);
      await expireStaleHoldsBatch(undefined, 150);
      const [usersSnap, eventsSnap, bookingsSnap, holdsSnap, auditSnap, paymentsSnap] =
        await Promise.all([
          adminDb.collection('users').get(),
          adminDb.collection('events').get(),
          adminDb.collection('bookings').orderBy('createdAt', 'desc').limit(200).get(),
          adminDb.collection('holds').orderBy('createdAt', 'desc').limit(200).get(),
          adminDb.collection('auditLogs').orderBy('timestamp', 'desc').limit(40).get(),
          adminDb.collection('payments').orderBy('createdAt', 'desc').limit(200).get(),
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
          activeOrganizers: users.filter((u) => u.role === 'organizer' && u.status === 'active')
            .length,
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
    }

    case 'getOrganizerDashboard': {
      const ctx = await requireRole(authHeader, ['organizer', 'admin']);
      const eventsSnap = await adminDb
        .collection('events')
        .where('organizerId', '==', ctx.uid)
        .get();
      const events = eventsSnap.docs
        .map((d) => d.data())
        .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
      const eventIds = events.map((e) => String(e.eventId));

      let bookings: Array<Record<string, unknown>> = [];
      let activeHolds: Array<Record<string, unknown>> = [];
      let payments: Array<Record<string, unknown>> = [];

      for (let i = 0; i < eventIds.length; i += 30) {
        const chunk = eventIds.slice(i, i + 30);
        const [bSnap, hSnap, pSnap] = await Promise.all([
          adminDb.collection('bookings').where('eventId', 'in', chunk).get(),
          adminDb
            .collection('holds')
            .where('eventId', 'in', chunk)
            .where('status', '==', 'active')
            .get(),
          adminDb.collection('payments').where('eventId', 'in', chunk).get(),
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
    }

    case 'getAdminUsers': {
      await requireRole(authHeader, ['admin']);
      const snap = await adminDb.collection('users').orderBy('createdAt', 'desc').limit(200).get();
      return { users: snap.docs.map((d) => d.data()) };
    }

    case 'getAdminEvents': {
      await requireRole(authHeader, ['admin']);
      const snap = await adminDb.collection('events').orderBy('createdAt', 'desc').limit(200).get();
      return { events: snap.docs.map((d) => d.data()) };
    }

    case 'getAdminBookings': {
      await requireRole(authHeader, ['admin']);
      const snap = await adminDb.collection('bookings').orderBy('createdAt', 'desc').limit(200).get();
      return { bookings: snap.docs.map((d) => d.data()) };
    }

    case 'getAdminPayments': {
      await requireRole(authHeader, ['admin']);
      const snap = await adminDb.collection('payments').orderBy('createdAt', 'desc').limit(200).get();
      return { payments: snap.docs.map((d) => d.data()) };
    }

    case 'getAuditLogs': {
      await requireRole(authHeader, ['admin']);
      const snap = await adminDb
        .collection('auditLogs')
        .orderBy('timestamp', 'desc')
        .limit(200)
        .get();
      return { logs: snap.docs.map((d) => d.data()) };
    }

    case 'getSystemSettings': {
      await requireRole(authHeader, ['admin']);
      const snap = await adminDb.collection('systemSettings').get();
      return { settings: snap.docs.map((d) => d.data()) };
    }

    case 'updateSystemSetting': {
      const adminCtx = await requireRole(authHeader, ['admin']);
      const parsed = z
        .object({
          key: z.string().trim().min(2).max(64),
          value: z.union([z.string(), z.number(), z.boolean()]),
        })
        .safeParse(data);
      if (!parsed.success) fail('invalid-argument', 'Invalid setting payload.');

      const now = Date.now();
      await adminDb.collection('systemSettings').doc(parsed.data.key).set({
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
    }

    case 'createNotification': {
      await requireRole(authHeader, ['admin']);
      const parsed = z
        .object({
          userId: z.string().min(1),
          title: z.string().trim().min(2).max(120),
          message: z.string().trim().min(2).max(500),
          type: z.enum(['info', 'success', 'warning', 'error']).default('info'),
        })
        .safeParse(data);
      if (!parsed.success) fail('invalid-argument', 'Invalid notification payload.');
      await createUserNotification({
        userId: parsed.data.userId,
        title: parsed.data.title,
        message: parsed.data.message,
        type: parsed.data.type ?? 'info',
      });
      return { ok: true };
    }

    case 'markNotificationRead': {
      const ctx = await requireAuth(authHeader);
      const notificationId = typeof data.notificationId === 'string' ? data.notificationId : '';
      if (!notificationId) fail('invalid-argument', 'notificationId is required.');
      const ref = adminDb.collection('notifications').doc(notificationId);
      const snap = await ref.get();
      if (!snap.exists) fail('not-found', 'Notification not found.');
      if (snap.data()?.userId !== ctx.uid) {
        fail('permission-denied', 'You can only update your own notifications.');
      }
      await ref.update({ read: true });
      return { notificationId, read: true };
    }

    case 'chatAssistant': {
      const parsed = z
        .object({
          message: z.string().trim().min(1).max(1500),
          history: z
            .array(
              z.object({
                role: z.enum(['user', 'assistant']),
                content: z.string().max(1500),
              })
            )
            .optional()
            .default([]),
          currentPath: z.string().max(200).optional(),
        })
        .safeParse(data);
      if (!parsed.success) {
        fail('invalid-argument', 'Please provide a valid chat message.');
      }

      let roleLabel: 'guest' | UserRole = 'guest';
      let uid: string | null = null;
      if (authHeader) {
        try {
          const ctx = await requireAuth(authHeader);
          roleLabel = ctx.role;
          uid = ctx.uid;
        } catch {
          roleLabel = 'guest';
          uid = null;
        }
      }

      return runGroqAssistant({
        message: parsed.data.message,
        history: (parsed.data.history ?? []).map((h) => ({
          role: h.role ?? 'user',
          content: h.content ?? '',
        })),
        roleLabel,
        uid,
        currentPath: parsed.data.currentPath,
      });
    }

    default:
      fail('not-found', `Unknown RPC method: ${fnName}`);
  }
}
