/**
 * Seeds local Firebase Auth & Firestore Emulators with rich multi-role accounts
 * (Admin, 2 Organizers, 2 Attendees), 10 multi-city events across India,
 * confirmed bookings, payment records (UPI QR, Card, NetBanking, Refunded),
 * active holds, notifications, system settings, and audit logs.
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

async function ensureAccount(
  email,
  password,
  displayName,
  role,
  defaultCity = 'Hyderabad',
  savedEventIds = []
) {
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
      savedEventIds,
      preferences: {
        defaultCity,
        phone: '+91 98765 43210',
        organizationBio:
          role === 'organizer' ? 'Curated architectural concert, summit & workshop productions.' : '',
        emailNotifications: true,
        holdReminders: true,
      },
      createdAt: Date.now() - 86400000,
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
await ensureAccount('yash@seatura.admin', 'yash@1234', 'Yash', 'admin', 'Hyderabad');
const organizerUser = await ensureAccount(
  'organizer@seatura.demo',
  'OrgPass123!',
  'Aarav Mehta',
  'organizer',
  'Hyderabad'
);
const organizerUser2 = await ensureAccount(
  'studio@seatura.demo',
  'OrgPass123!',
  'Kavya Nair Productions',
  'organizer',
  'Bengaluru'
);
const guestUser = await ensureAccount(
  'guest@seatura.demo',
  'GuestPass123!',
  'Maya Rao',
  'user',
  'Hyderabad',
  ['hyderabad-indie-symphony', 'hyderabad-cloud-concurrency-conf']
);
const arjunUser = await ensureAccount(
  'arjun@seatura.demo',
  'GuestPass123!',
  'Arjun Verma',
  'user',
  'Bengaluru',
  ['symphony-under-the-stars']
);

const now = Date.now();

const demoEvents = [
  {
    eventId: 'hyderabad-indie-symphony',
    title: 'Hyderabad Indie Symphony Night',
    slug: 'hyderabad-indie-symphony',
    description:
      'An acoustic evening at Shilpakala Vedika blending indie strings, spatial stage lighting, and tiered auditorium seating.',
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
    confirmedSeats: 4,
    availableSeats: 146,
    heldSeatIds: [],
    confirmedSeatIds: ['A1', 'A2', 'B6', 'B7'],
    bookingClosesAt: null,
    status: 'published',
    createdAt: now - 96400000,
    updatedAt: now,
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
    confirmedSeats: 2,
    availableSeats: 118,
    heldSeatIds: [],
    confirmedSeatIds: ['A7', 'A8'],
    bookingClosesAt: null,
    status: 'published',
    createdAt: now - 86400000,
    updatedAt: now,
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
    confirmedSeats: 3,
    availableSeats: 117,
    heldSeatIds: [],
    confirmedSeatIds: ['C5', 'C6', 'C7'],
    bookingClosesAt: null,
    status: 'published',
    createdAt: now - 72000000,
    updatedAt: now,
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
    confirmedSeats: 2,
    availableSeats: 58,
    heldSeatIds: [],
    confirmedSeatIds: ['B3', 'B4'],
    bookingClosesAt: null,
    status: 'published',
    createdAt: now - 56000000,
    updatedAt: now,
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
    heldSeatIds: [],
    confirmedSeatIds: [],
    bookingClosesAt: null,
    status: 'published',
    createdAt: now - 36000000,
    updatedAt: now,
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
    heldSeatIds: [],
    confirmedSeatIds: [],
    bookingClosesAt: null,
    status: 'published',
    createdAt: now - 18000000,
    updatedAt: now,
  },
  {
    eventId: 'chennai-motorsport-esports',
    title: 'Chennai Pro Formula Simulator Cup',
    slug: 'chennai-motorsport-esports',
    description:
      'Arena-scale motorsport simulation championship with multi-camera pit telemetry and live crowd commentary.',
    category: 'Sports',
    coverImage:
      'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: organizerUser2.uid,
    organizerName: 'Kavya Nair Productions',
    venue: 'Nehru Indoor Arena',
    city: 'Chennai',
    country: 'India',
    eventDate: '2027-01-04',
    startTime: '16:00',
    endTime: '21:30',
    pricePerSeat: 599,
    currency: 'INR',
    highlights: ['Pit Lane Experience', '4K Arena Wall'],
    capacity: 112,
    activeHeldSeats: 0,
    confirmedSeats: 0,
    availableSeats: 112,
    heldSeatIds: [],
    confirmedSeatIds: [],
    bookingClosesAt: null,
    status: 'published',
    createdAt: now - 15000000,
    updatedAt: now,
  },
  {
    eventId: 'hyderabad-standup-comedy-gala',
    title: 'Hyderabad Midnight Comedy & Theater Gala',
    slug: 'hyderabad-standup-comedy-gala',
    description:
      'Stand-up comedy & improv theater showcase featuring touring headliners in an intimate tiered hall.',
    category: 'Entertainment',
    coverImage:
      'https://images.unsplash.com/photo-1527224857830-43a7acc85260?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: organizerUser.uid,
    organizerName: 'Aarav Mehta',
    venue: 'Lamakaan Heritage Stage',
    city: 'Hyderabad',
    country: 'India',
    eventDate: '2027-01-09',
    startTime: '20:00',
    endTime: '22:30',
    pricePerSeat: 399,
    currency: 'INR',
    highlights: ['Front Row Laugh Zone', 'Beverage Voucher'],
    capacity: 84,
    activeHeldSeats: 0,
    confirmedSeats: 0,
    availableSeats: 84,
    heldSeatIds: [],
    confirmedSeatIds: [],
    bookingClosesAt: null,
    status: 'published',
    createdAt: now - 12000000,
    updatedAt: now,
  },
  {
    eventId: 'bengaluru-quantum-edu-summit',
    title: 'Bengaluru Quantum Computing & Research Summit',
    slug: 'bengaluru-quantum-edu-summit',
    description:
      'Academic and industry symposium for researchers, faculty, and students exploring fault-tolerant qubits.',
    category: 'Education',
    coverImage:
      'https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: organizerUser2.uid,
    organizerName: 'Kavya Nair Productions',
    venue: 'IISc Main Auditorium',
    city: 'Bengaluru',
    country: 'India',
    eventDate: '2027-01-12',
    startTime: '10:00',
    endTime: '17:00',
    pricePerSeat: 299,
    currency: 'INR',
    highlights: ['Research Keynotes', 'Digital Proceedings'],
    capacity: 140,
    activeHeldSeats: 0,
    confirmedSeats: 0,
    availableSeats: 140,
    heldSeatIds: [],
    confirmedSeatIds: [],
    bookingClosesAt: null,
    status: 'published',
    createdAt: now - 9000000,
    updatedAt: now,
  },
  {
    eventId: 'goa-acoustic-sunset-fest',
    title: 'Goa Cliffside Acoustic Sunset Session (Sold Out Window)',
    slug: 'goa-acoustic-sunset-fest',
    description:
      'Limited sunset acoustic session overlooking Vagator cliffs — bookings automatically closed upon schedule cutoff.',
    category: 'Music',
    coverImage:
      'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1400&q=80',
    gallery: [],
    organizerId: organizerUser.uid,
    organizerName: 'Aarav Mehta',
    venue: 'Chapora Cliff Stage',
    city: 'Goa',
    country: 'India',
    eventDate: '2026-12-10',
    startTime: '17:30',
    endTime: '21:00',
    pricePerSeat: 1499,
    currency: 'INR',
    highlights: ['Sunset Deck', 'Closed Booking Window Example'],
    capacity: 56,
    activeHeldSeats: 0,
    confirmedSeats: 0,
    availableSeats: 56,
    heldSeatIds: [],
    confirmedSeatIds: [],
    bookingClosesAt: now - 3600000,
    status: 'closed',
    createdAt: now - 110000000,
    updatedAt: now,
  },
];

for (const ev of demoEvents) {
  await db.collection('events').doc(ev.eventId).set(ev, { merge: true });
}

const sampleNow = now - 600000;

const sampleBookings = [
  {
    bookingId: 'sample-booking-hyd-1',
    eventId: 'hyderabad-indie-symphony',
    eventTitle: 'Hyderabad Indie Symphony Night',
    eventDate: '2026-12-16',
    eventStartTime: '19:00',
    eventVenue: 'Shilpakala Vedika',
    eventCity: 'Hyderabad',
    userId: guestUser.uid,
    userEmail: 'guest@seatura.demo',
    organizerId: organizerUser.uid,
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
    idempotencyKeyHash: 'sample-hash-1',
    createdAt: sampleNow,
    confirmedAt: sampleNow,
    cancelledAt: null,
    bookingReference: 'SEA-HYD-DEMO01',
  },
  {
    bookingId: 'sample-booking-hyd-2',
    eventId: 'hyderabad-cloud-concurrency-conf',
    eventTitle: 'Hyderabad Distributed Systems & AI Conf',
    eventDate: '2026-12-21',
    eventStartTime: '09:30',
    eventVenue: 'HICC Novotel Convention Center',
    eventCity: 'Hyderabad',
    userId: guestUser.uid,
    userEmail: 'guest@seatura.demo',
    organizerId: organizerUser.uid,
    holdId: 'sample-hold-hyd-2',
    seatCount: 2,
    seatLabels: ['A7', 'A8'],
    pricePerSeat: 1299,
    totalAmount: 2598,
    currency: 'INR',
    paymentId: 'sample-payment-hyd-2',
    paymentMethod: 'card',
    paymentStatus: 'paid',
    transactionRef: 'TXN-DEMO-HYD002',
    status: 'confirmed',
    idempotencyKeyHash: 'sample-hash-2',
    createdAt: sampleNow - 1800000,
    confirmedAt: sampleNow - 1800000,
    cancelledAt: null,
    bookingReference: 'SEA-HIC-DEMO02',
  },
  {
    bookingId: 'sample-booking-blr-1',
    eventId: 'symphony-under-the-stars',
    eventTitle: 'Symphony Under The Stars',
    eventDate: '2026-12-18',
    eventStartTime: '19:30',
    eventVenue: 'Grand Lyric Pavilion',
    eventCity: 'Bengaluru',
    userId: arjunUser.uid,
    userEmail: 'arjun@seatura.demo',
    organizerId: organizerUser.uid,
    holdId: 'sample-hold-blr-1',
    seatCount: 3,
    seatLabels: ['C5', 'C6', 'C7'],
    pricePerSeat: 999,
    totalAmount: 2997,
    currency: 'INR',
    paymentId: 'sample-payment-blr-1',
    paymentMethod: 'netbanking',
    paymentStatus: 'paid',
    transactionRef: 'TXN-DEMO-BLR003',
    status: 'confirmed',
    idempotencyKeyHash: 'sample-hash-3',
    createdAt: sampleNow - 3600000,
    confirmedAt: sampleNow - 3600000,
    cancelledAt: null,
    bookingReference: 'SEA-BLR-DEMO03',
  },
  {
    bookingId: 'sample-booking-mum-1',
    eventId: 'spatial-architecture-salon',
    eventTitle: 'Modern Spatial Architecture Salon',
    eventDate: '2026-12-24',
    eventStartTime: '18:00',
    eventVenue: 'Stonehouse Studio',
    eventCity: 'Mumbai',
    userId: arjunUser.uid,
    userEmail: 'arjun@seatura.demo',
    organizerId: adminUser.uid,
    holdId: 'sample-hold-mum-1',
    seatCount: 2,
    seatLabels: ['B3', 'B4'],
    pricePerSeat: 650,
    totalAmount: 1300,
    currency: 'INR',
    paymentId: 'sample-payment-mum-1',
    paymentMethod: 'upi_qr',
    paymentStatus: 'paid',
    transactionRef: 'TXN-DEMO-MUM004',
    status: 'confirmed',
    idempotencyKeyHash: 'sample-hash-4',
    createdAt: sampleNow - 5400000,
    confirmedAt: sampleNow - 5400000,
    cancelledAt: null,
    bookingReference: 'SEA-MUM-DEMO04',
  },
];

for (const b of sampleBookings) {
  await db.collection('bookings').doc(b.bookingId).set(b);
  await db.collection('payments').doc(b.paymentId).set({
    paymentId: b.paymentId,
    bookingId: b.bookingId,
    bookingReference: b.bookingReference,
    holdId: b.holdId,
    eventId: b.eventId,
    eventTitle: b.eventTitle,
    organizerId: b.organizerId,
    userId: b.userId,
    userEmail: b.userEmail,
    seatCount: b.seatCount,
    unitPrice: b.pricePerSeat,
    amount: b.totalAmount,
    currency: b.currency,
    method: b.paymentMethod,
    cardLast4: b.paymentMethod === 'card' ? '4242' : null,
    upiId: b.paymentMethod === 'upi_qr' ? 'maya@okaxis' : null,
    transactionRef: b.transactionRef,
    status: b.paymentStatus,
    createdAt: b.createdAt,
    refundedAt: null,
  });
}

await db.collection('notifications').doc('sample-notif-1').set({
  notificationId: 'sample-notif-1',
  userId: guestUser.uid,
  title: 'Confirmed: Hyderabad Indie Symphony Night',
  message: 'Seats A1, A2 locked & confirmed (SEA-HYD-DEMO01). Open My Bookings for your QR gate pass.',
  type: 'success',
  read: false,
  createdAt: sampleNow,
});

await db.collection('notifications').doc('sample-notif-2').set({
  notificationId: 'sample-notif-2',
  userId: guestUser.uid,
  title: 'Tech Pass Ready: Distributed Systems Conf',
  message: 'Seats A7, A8 confirmed at HICC Novotel Convention Center (SEA-HIC-DEMO02).',
  type: 'info',
  read: false,
  createdAt: sampleNow - 1800000,
});

await db.collection('auditLogs').doc('sample-audit-1').set({
  logId: 'sample-audit-1',
  action: 'SEED_DEMO_ENVIRONMENT',
  actorId: adminUser.uid,
  actorRole: 'admin',
  resourceType: 'system',
  resourceId: 'seatura-event-booking',
  timestamp: sampleNow,
  metadata: { eventsSeeded: demoEvents.length, bookingsSeeded: sampleBookings.length },
});

await db.collection('systemSettings').doc('holdDurationSeconds').set({
  key: 'holdDurationSeconds',
  value: 120,
  updatedAt: now,
});
await db.collection('systemSettings').doc('maxSeatsPerHold').set({
  key: 'maxSeatsPerHold',
  value: 500,
  updatedAt: now,
});
await db.collection('systemSettings').doc('defaultCurrency').set({
  key: 'defaultCurrency',
  value: 'INR',
  updatedAt: now,
});

console.log('Seeded 5 multi-role accounts, 10 multi-city events, and 4 bookings/payments in emulators.');
