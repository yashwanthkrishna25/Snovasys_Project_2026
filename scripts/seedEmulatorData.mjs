/**
 * Seeds local Firebase Auth & Firestore Emulators with Admin, Organizer, User accounts,
 * 6 published events across Hyderabad, Bengaluru, Mumbai, Pune, and Delhi,
 * plus sample confirmed booking & payment records.
 */
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.GCLOUD_PROJECT = 'seatura-event-booking';

import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp({ projectId: 'seatura-event-booking' });

const auth = getAuth();
const db = getFirestore();

async function ensureAccount(email, password, displayName, role, defaultCity = 'Hyderabad') {
  let user;
  try {
    user = await auth.getUserByEmail(email);
  } catch {
    user = await auth.createUser({ email, password, displayName, emailVerified: true });
  }
  await auth.setCustomUserClaims(user.uid, { role });
  await db.collection('users').doc(user.uid).set(
    {
      uid: user.uid,
      displayName,
      email,
      photoURL: null,
      role,
      status: 'active',
      emailVerified: true,
      preferences: {
        defaultCity,
        phone: '+91 98765 43210',
        organizationBio: role === 'organizer' ? 'Curated architectural concert & tech events.' : '',
        emailNotifications: true,
        holdReminders: true,
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    { merge: true }
  );
  return user;
}

const adminUser = await ensureAccount(
  'admin@seatura.demo',
  'AdminPass123!',
  'SEATURA Admin',
  'admin',
  'Hyderabad'
);
const organizerUser = await ensureAccount(
  'organizer@seatura.demo',
  'OrgPass123!',
  'Aarav Mehta',
  'organizer',
  'Hyderabad'
);
const guestUser = await ensureAccount(
  'guest@seatura.demo',
  'GuestPass123!',
  'Maya Rao',
  'user',
  'Hyderabad'
);

const demoEvents = [
  {
    eventId: 'hyderabad-indie-symphony',
    title: 'Hyderabad Indie Symphony Night',
    slug: 'hyderabad-indie-symphony',
    description:
      'An acoustic evening at Shilpakala Vedika blending indie strings, spatial stage lighting, and tiered seating.',
    category: 'Music',
    coverImage:
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: organizerUser.uid,
    organizerName: 'Aarav Mehta',
    venue: 'Shilpakala Vedika',
    city: 'Hyderabad',
    country: 'India',
    eventDate: '2026-12-16',
    startTime: '19:00',
    endTime: '22:00',
    pricePerSeat: 799,
    currency: 'INR',
    highlights: ['Dolby Acoustic Hall', 'Instant QR E-Ticket', 'Assigned Zone'],
    capacity: 150,
    activeHeldSeats: 0,
    confirmedSeats: 2,
    availableSeats: 148,
    heldSeatIds: [],
    confirmedSeatIds: ['A1', 'A2'],
    bookingClosesAt: null,
    status: 'published',
    createdAt: Date.now() - 96400000,
    updatedAt: Date.now(),
  },
  {
    eventId: 'hyderabad-cloud-concurrency-conf',
    title: 'Hyderabad Distributed Systems & AI Conf',
    slug: 'hyderabad-cloud-concurrency-conf',
    description:
      'Engineering deep dives on Firestore transactions, idempotent APIs, and production LLM agents at HITEC City.',
    category: 'Technology',
    coverImage:
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: organizerUser.uid,
    organizerName: 'Aarav Mehta',
    venue: 'HICC Novotel Convention Center',
    city: 'Hyderabad',
    country: 'India',
    eventDate: '2026-12-21',
    startTime: '09:30',
    endTime: '17:30',
    pricePerSeat: 1299,
    currency: 'INR',
    highlights: ['Live Architecture Labs', 'Lunch Included', 'Certificate'],
    capacity: 120,
    activeHeldSeats: 0,
    confirmedSeats: 0,
    availableSeats: 120,
    status: 'published',
    createdAt: Date.now() - 86400000,
    updatedAt: Date.now(),
  },
  {
    eventId: 'symphony-under-the-stars',
    title: 'Symphony Under The Stars',
    slug: 'symphony-under-the-stars',
    description:
      'An intimate open-air orchestral evening featuring contemporary chamber compositions, spatial lighting, and tiered acoustic seating.',
    category: 'Music',
    coverImage:
      'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: organizerUser.uid,
    organizerName: 'Aarav Mehta',
    venue: 'Grand Lyric Pavilion',
    city: 'Bengaluru',
    country: 'India',
    eventDate: '2026-12-18',
    startTime: '19:30',
    endTime: '22:00',
    pricePerSeat: 999,
    currency: 'INR',
    highlights: ['Open-Air Amphitheatre', 'VIP Lounge Option'],
    capacity: 120,
    activeHeldSeats: 0,
    confirmedSeats: 0,
    availableSeats: 120,
    status: 'published',
    createdAt: Date.now() - 72000000,
    updatedAt: Date.now(),
  },
  {
    eventId: 'spatial-architecture-salon',
    title: 'Modern Spatial Architecture Salon',
    slug: 'spatial-architecture-salon',
    description:
      'A curated evening exploring acoustic materiality, stone geometry, and minimalist stage architecture.',
    category: 'Art and Culture',
    coverImage:
      'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: adminUser.uid,
    organizerName: 'SEATURA Admin',
    venue: 'Stonehouse Studio',
    city: 'Mumbai',
    country: 'India',
    eventDate: '2026-12-24',
    startTime: '18:00',
    endTime: '21:00',
    pricePerSeat: 650,
    currency: 'INR',
    highlights: ['Curated Exhibition', 'Networking Dinner'],
    capacity: 60,
    activeHeldSeats: 0,
    confirmedSeats: 0,
    availableSeats: 60,
    status: 'published',
    createdAt: Date.now() - 56000000,
    updatedAt: Date.now(),
  },
  {
    eventId: 'pune-product-design-workshop',
    title: 'Editorial UI & Three.js Workshop',
    slug: 'pune-product-design-workshop',
    description:
      'Hands-on masterclass on React Three Fiber performance, editorial typography, and accessible design systems.',
    category: 'Workshops',
    coverImage:
      'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: organizerUser.uid,
    organizerName: 'Aarav Mehta',
    venue: 'Baner Design Loft',
    city: 'Pune',
    country: 'India',
    eventDate: '2026-12-27',
    startTime: '10:30',
    endTime: '16:00',
    pricePerSeat: 499,
    currency: 'INR',
    highlights: ['Hands-On Code Lab', 'Free Entry Kit'],
    capacity: 40,
    activeHeldSeats: 0,
    confirmedSeats: 0,
    availableSeats: 40,
    status: 'published',
    createdAt: Date.now() - 36000000,
    updatedAt: Date.now(),
  },
  {
    eventId: 'delhi-founders-forum',
    title: 'New Delhi Founders & Ventures Forum',
    slug: 'delhi-founders-forum',
    description:
      'Community leadership roundtable covering B2B SaaS growth, engineering culture, and product strategy.',
    category: 'Business',
    coverImage:
      'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: adminUser.uid,
    organizerName: 'SEATURA Admin',
    venue: 'India Habitat Centre',
    city: 'Delhi',
    country: 'India',
    eventDate: '2026-12-30',
    startTime: '14:00',
    endTime: '19:00',
    pricePerSeat: 0,
    currency: 'INR',
    highlights: ['Free Community Pass', 'Founder Q&A'],
    capacity: 90,
    activeHeldSeats: 0,
    confirmedSeats: 0,
    availableSeats: 90,
    status: 'published',
    createdAt: Date.now() - 18000000,
    updatedAt: Date.now(),
  },
];

for (const ev of demoEvents) {
  await db.collection('events').doc(ev.eventId).set(ev, { merge: true });
}

// Seed one sample confirmed booking + payment for Maya Rao so dashboards & payments pages are immediately rich
const sampleNow = Date.now() - 600000;
await db.collection('bookings').doc('sample-booking-hyd-1').set({
  bookingId: 'sample-booking-hyd-1',
  eventId: 'hyderabad-indie-symphony',
  eventTitle: 'Hyderabad Indie Symphony Night',
  eventDate: '2026-12-16',
  eventStartTime: '19:00',
  eventVenue: 'Shilpakala Vedika',
  eventCity: 'Hyderabad',
  userId: guestUser.uid,
  holdId: 'sample-hold-hyd-1',
  seatCount: 2,
  seatLabels: ['A1', 'A2'],
  pricePerSeat: 799,
  totalAmount: 1598,
  currency: 'INR',
  paymentId: 'sample-payment-hyd-1',
  paymentMethod: 'upi_qr',
  paymentStatus: 'paid',
  transactionRef: 'TXN-DEMO-HYD001',
  status: 'confirmed',
  idempotencyKeyHash: 'sample-hash',
  createdAt: sampleNow,
  confirmedAt: sampleNow,
  cancelledAt: null,
  bookingReference: 'SEA-HYD-DEMO01',
});

await db.collection('payments').doc('sample-payment-hyd-1').set({
  paymentId: 'sample-payment-hyd-1',
  bookingId: 'sample-booking-hyd-1',
  bookingReference: 'SEA-HYD-DEMO01',
  holdId: 'sample-hold-hyd-1',
  eventId: 'hyderabad-indie-symphony',
  eventTitle: 'Hyderabad Indie Symphony Night',
  organizerId: organizerUser.uid,
  userId: guestUser.uid,
  userEmail: 'guest@seatura.demo',
  seatCount: 2,
  unitPrice: 799,
  amount: 1598,
  currency: 'INR',
  method: 'upi_qr',
  cardLast4: null,
  upiId: 'maya@okaxis',
  transactionRef: 'TXN-DEMO-HYD001',
  status: 'paid',
  createdAt: sampleNow,
  refundedAt: null,
});

await db.collection('notifications').doc('sample-notif-1').set({
  notificationId: 'sample-notif-1',
  userId: guestUser.uid,
  title: 'Welcome to SEATURA Hyderabad',
  message: 'Your booking SEA-HYD-DEMO01 for Hyderabad Indie Symphony Night is confirmed.',
  type: 'success',
  read: false,
  createdAt: sampleNow,
});

await db.collection('auditLogs').doc('sample-audit-1').set({
  logId: 'sample-audit-1',
  action: 'SEED_DEMO_ENVIRONMENT',
  actorId: adminUser.uid,
  actorRole: 'admin',
  resourceType: 'system',
  resourceId: 'seatura-event-booking',
  timestamp: sampleNow,
  metadata: { eventsSeeded: demoEvents.length },
});

console.log('Seeded demo accounts, 6 multi-city events, and sample booking/payment in emulators.');
