/**
 * Seeds local Firebase Auth & Firestore Emulators with demo Admin, Organizer, User,
 * and 3 published events for interactive browser preview.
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

async function ensureAccount(email, password, displayName, role) {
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
  'admin'
);
const organizerUser = await ensureAccount(
  'organizer@seatura.demo',
  'OrgPass123!',
  'Aarav Mehta',
  'organizer'
);
await ensureAccount('guest@seatura.demo', 'GuestPass123!', 'Maya Rao', 'user');

const demoEvents = [
  {
    eventId: 'symphony-under-the-stars',
    title: 'Symphony Under The Stars',
    slug: 'symphony-under-the-stars',
    description:
      'An intimate open-air orchestral evening featuring contemporary chamber compositions, spatial lighting, and tiered acoustic seating.',
    category: 'Music',
    coverImage:
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: organizerUser.uid,
    organizerName: 'Aarav Mehta',
    venue: 'Grand Lyric Pavilion',
    city: 'Bengaluru',
    country: 'India',
    eventDate: '2026-12-18',
    startTime: '19:30',
    endTime: '22:00',
    capacity: 120,
    activeHeldSeats: 4,
    confirmedSeats: 28,
    availableSeats: 88,
    status: 'published',
    createdAt: Date.now() - 86400000,
    updatedAt: Date.now(),
  },
  {
    eventId: 'distributed-systems-summit-2026',
    title: 'Distributed Systems & Concurrency Summit',
    slug: 'distributed-systems-summit-2026',
    description:
      'Deep technical keynotes on database isolation, idempotent API design, and zero-oversell reservation engines.',
    category: 'Technology',
    coverImage:
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: organizerUser.uid,
    organizerName: 'Aarav Mehta',
    venue: 'Horizon Auditorium',
    city: 'Hyderabad',
    country: 'India',
    eventDate: '2026-12-22',
    startTime: '10:00',
    endTime: '17:30',
    capacity: 80,
    activeHeldSeats: 0,
    confirmedSeats: 16,
    availableSeats: 64,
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
    eventDate: '2026-12-29',
    startTime: '18:00',
    endTime: '21:00',
    capacity: 45,
    activeHeldSeats: 0,
    confirmedSeats: 9,
    availableSeats: 36,
    status: 'published',
    createdAt: Date.now() - 36000000,
    updatedAt: Date.now(),
  },
];

for (const ev of demoEvents) {
  await db.collection('events').doc(ev.eventId).set(ev, { merge: true });
}

console.log('Seeded demo accounts and 3 published events in local emulators.');

