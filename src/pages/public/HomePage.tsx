import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Database,
  Layers,
  Lock,
  MapPin,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { EventArenaScene } from '@/components/three/EventArenaScene';
import { EmptyState, SkeletonCard } from '@/components/ui/UIPrimitives';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import { useAuth } from '@/contexts/AuthContext';
import { subscribePublishedEvents } from '@/services/events/eventService';
import { EVENT_CATEGORIES, type SeaturaEvent } from '@/types/domain';
import { isEventBookingClosed } from '@/utils/seatLayout';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Discover by City',
    desc: 'Search live events in Hyderabad, Bengaluru, Mumbai, or any city with real-time Firestore availability.',
  },
  {
    step: '02',
    title: 'Inspect 3D Capacity',
    desc: 'Preview venue seating proportions in interactive Three.js and pick an exact integer seat quantity.',
  },
  {
    step: '03',
    title: 'Lock a 120s Hold',
    desc: 'An atomic Firestore transaction reserves your seats with a visible 2-minute countdown.',
  },
  {
    step: '04',
    title: 'Pay via QR / Card',
    desc: 'Confirm idempotently with UPI QR Code, Card, or NetBanking — retries never duplicate bookings.',
  },
  {
    step: '05',
    title: 'Instant E-Ticket Pass',
    desc: 'Receive a scannable booking QR pass, payment receipt, and instant cancellation refund protection.',
  },
];

const ROLE_TABS = [
  {
    id: 'user' as const,
    label: 'Attendee (User)',
    icon: Ticket,
    headline: 'Fair, Fast Reservations With Live Countdown',
    points: [
      'Search any city (Hyderabad, Bengaluru, Mumbai) or category with live seat updates',
      'Hold 1 to N seats atomically for 120 seconds with real-time countdown',
      'Checkout via UPI QR Code, Card, or NetBanking with idempotent confirmation',
      'Save favorite events, inspect gate-entry QR e-tickets, and cancel with instant seat release',
    ],
    ctaLabel: 'Browse Live Events',
    ctaTo: '/events',
  },
  {
    id: 'organizer' as const,
    label: 'Event Organizer',
    icon: Briefcase,
    headline: 'Full Event Lifecycle, Photo Upload & Gate Check-In',
    points: [
      'Create events with device photo upload, ticket pricing, highlights, and fixed capacity',
      'Verify & check in attendee tickets by booking reference (SEA-...) in real time',
      'Monitor active holds, confirmed reservations, and utilization analytics per event',
      'Track UPI/Card/NetBanking revenue and export bookings & payments CSV reports',
    ],
    ctaLabel: 'Launch Organizer Studio',
    ctaTo: '/register',
  },
  {
    id: 'admin' as const,
    label: 'Administrator',
    icon: ShieldCheck,
    headline: 'Complete Governance, Reconciliation & Audit Control',
    points: [
      'Manage all users, promote/revoke organizers via custom claims, and suspend accounts',
      'Inspect platform-wide bookings, payments, refunds, and immutable audit logs',
      'Run server-side Inventory Reconciliation verifying capacity - held - confirmed = available',
      'Broadcast role-targeted notifications and tune global hold/seat platform settings',
    ],
    ctaLabel: 'Explore Trust Architecture',
    ctaTo: '/about',
  },
];

const FAQS = [
  {
    q: 'How does SEATURA guarantee zero overselling when 100 users click at once?',
    a: 'Every hold and confirmation runs inside a serialized Firestore transaction anchored on the shared events/{eventId} document. If two users claim the final seat simultaneously, Firestore optimistic concurrency aborts the conflicting transaction and retries cleanly until only one succeeds.',
  },
  {
    q: 'What happens if I lose internet right after clicking Confirm & Pay?',
    a: 'The frontend persists a unique idempotency key per hold confirmation in sessionStorage. Retrying sends the exact same key to the backend, which hashes it into a deterministic idempotencyKeys document and returns the original booking without creating a duplicate.',
  },
  {
    q: 'Do expired 120-second holds get stuck forever?',
    a: 'No. SEATURA combines a scheduled expiry sweeper with lazy transactional cleanup whenever anyone checks availability, loads an event, or starts a new hold, guaranteeing expired seats return to inventory exactly once.',
  },
];

const FEATURED_CITIES = ['Hyderabad', 'Bengaluru', 'Mumbai', 'Pune', 'Delhi'];

export const HomePage: React.FC = () => {
  const { role } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [events, setEvents] = useState<SeaturaEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [heroSearch, setHeroSearch] = useState('');
  const [activeRoleTab, setActiveRoleTab] = useState<'user' | 'organizer' | 'admin'>('user');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [simHeld, setSimHeld] = useState(12);
  const [simConfirmed, setSimConfirmed] = useState(34);
  const simCapacity = 100;

  useEffect(() => {
    if (location.hash === '#how-it-works') {
      document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [location.hash]);

  useEffect(() => {
    const unsub = subscribePublishedEvents(
      (list) => {
        setEvents(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsub;
  }, []);

  const liveStats = useMemo(() => {
    const totalCapacity = events.reduce((sum, ev) => sum + Math.max(0, ev.capacity ?? 0), 0);
    const heldSeats = events.reduce((sum, ev) => sum + Math.max(0, ev.activeHeldSeats ?? 0), 0);
    const confirmedSeats = events.reduce((sum, ev) => sum + Math.max(0, ev.confirmedSeats ?? 0), 0);
    const openSeats = events.reduce(
      (sum, ev) =>
        sum + Math.max(0, ev.capacity - (ev.activeHeldSeats ?? 0) - (ev.confirmedSeats ?? 0)),
      0
    );
    const cities = Array.from(new Set(events.map((e) => e.city).filter(Boolean)));
    return {
      eventCount: events.length,
      totalCapacity,
      heldSeats,
      confirmedSeats,
      openSeats,
      cities: cities.length > 0 ? cities : FEATURED_CITIES,
    };
  }, [events]);

  const heroShowcaseEvent = useMemo(() => {
    return (
      events.find(
        (ev) => !isEventBookingClosed(ev) && ev.capacity - (ev.activeHeldSeats ?? 0) - (ev.confirmedSeats ?? 0) > 0
      ) ??
      events[0] ??
      null
    );
  }, [events]);

  const hostTarget =
    role === 'organizer' || role === 'admin' ? '/organizer/events/create' : '/register';

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = heroSearch.trim();
    if (!q) {
      navigate('/events');
      return;
    }
    navigate(`/events?location=${encodeURIComponent(q)}`);
  };

  const selectedRoleData = ROLE_TABS.find((t) => t.id === activeRoleTab) ?? ROLE_TABS[0];

  return (
    <div className="overflow-x-hidden">
      {/* Hero Section */}
      <section className="relative ambient-coral-glow border-b border-stone-200/80 dark:border-moss-800">
        <div className="mx-auto grid max-w-7xl items-center gap-8 sm:gap-12 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-12 lg:px-8 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65 }}
            className="min-w-0 w-full lg:col-span-6"
          >
            <span className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-coral-200 bg-coral-50 px-3 py-1 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.12em] sm:tracking-[0.18em] text-coral-700 dark:border-coral/30 dark:bg-coral/15 dark:text-coral-300">
              <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-coral" />
              Snovasys Challenge &bull; Real-Time Booking Engine
            </span>

            <h1 className="mt-4 sm:mt-5 font-serif text-3xl font-semibold leading-[1.08] text-moss dark:text-white sm:text-5xl lg:text-6xl">
              Find Your Moment.{' '}
              <span className="block text-moss/90 dark:text-stone-200">
                Reserve Your <span className="italic text-coral">Experience.</span>
              </span>
            </h1>

            <p className="mt-4 sm:mt-5 max-w-xl text-sm sm:text-lg leading-relaxed text-stone-600 dark:text-stone-300">
              Discover extraordinary concerts, summits, and workshops by city. Lock seats for 120
              seconds, pay via QR or Card idempotently, and never face overselling.
            </p>

            {/* Instant City / Event Search Bar */}
            <form
              onSubmit={handleHeroSearch}
              className="mt-6 flex flex-col gap-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-card dark:border-moss-700 dark:bg-moss-950 sm:flex-row"
            >
              <div className="relative flex-1">
                <MapPin
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-coral"
                />
                <input
                  type="text"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="Search city (e.g. Hyderabad, Bengaluru) or event…"
                  aria-label="Search city or event"
                  className="w-full rounded-xl bg-transparent py-2.5 pl-10 pr-3 text-sm text-moss placeholder:text-stone-500 focus:outline-none dark:text-stone-100 dark:placeholder:text-stone-400"
                />
              </div>
              <button type="submit" className="btn-coral rounded-xl px-5 py-2.5 text-xs">
                <Search size={15} />
                Find Events
              </button>
            </form>

            {/* Quick City Filter Pills */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-stone-500 dark:text-stone-400">Popular cities:</span>
              {FEATURED_CITIES.map((city) => (
                <Link
                  key={city}
                  to={`/events?location=${encodeURIComponent(city)}`}
                  className="rounded-full border border-stone-200 bg-white px-3 py-1 font-medium text-moss transition-colors hover:border-coral hover:text-coral dark:border-moss-700 dark:bg-moss-900 dark:text-stone-200"
                >
                  {city}
                </Link>
              ))}
            </div>

            <div className="mt-6 sm:mt-7 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
              <Link to="/events" className="btn-primary w-full sm:w-auto px-6 py-3 sm:px-7 sm:py-3.5 text-sm">
                Explore All Events
                <ArrowRight size={16} />
              </Link>
              <Link to={hostTarget} className="btn-secondary w-full sm:w-auto px-6 py-3 sm:px-7 sm:py-3.5 text-sm">
                Host an Event
              </Link>
            </div>

            <div className="mt-8 sm:mt-9 grid grid-cols-3 gap-3 sm:gap-4 border-t border-stone-200 pt-5 sm:pt-6 dark:border-moss-800">
              <div className="min-w-0">
                <p className="font-sans text-base sm:text-lg font-bold text-moss dark:text-white tabular-nums">
                  {liveStats.eventCount > 0 ? liveStats.eventCount : 'Live'}
                </p>
                <p className="text-[11px] sm:text-xs text-stone-600 dark:text-stone-400">Published events</p>
              </div>
              <div className="min-w-0">
                <p className="font-sans text-base sm:text-lg font-bold text-moss dark:text-white tabular-nums">
                  {liveStats.openSeats > 0 ? liveStats.openSeats : '120s'}
                </p>
                <p className="text-[11px] sm:text-xs text-stone-600 dark:text-stone-400">
                  {liveStats.openSeats > 0 ? 'Live open seats' : 'Hold lock window'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="font-sans text-base sm:text-lg font-bold text-moss dark:text-white tabular-nums">
                  0%
                </p>
                <p className="text-[11px] sm:text-xs text-stone-600 dark:text-stone-400">Oversell tolerance</p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="min-w-0 w-full lg:col-span-6"
          >
            <div className="relative w-full max-w-full overflow-hidden rounded-3xl border border-stone-200 bg-white p-2 sm:p-2.5 shadow-card-hover dark:border-moss-700 dark:bg-moss-950">
              <EventArenaScene
                mode="hero"
                eventTitle={heroShowcaseEvent?.title || 'SEATURA Live Auditorium Hall'}
                capacity={liveStats.totalCapacity > 0 ? liveStats.totalCapacity : 120}
                availableSeats={liveStats.openSeats > 0 ? liveStats.openSeats : 82}
                activeHeldSeats={liveStats.heldSeats}
                confirmedSeats={liveStats.confirmedSeats > 0 ? liveStats.confirmedSeats : 28}
                heldSeatIds={heroShowcaseEvent?.heldSeatIds ?? []}
                confirmedSeatIds={heroShowcaseEvent?.confirmedSeatIds ?? []}
                className="h-[370px] w-full sm:h-[445px]"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Featured Events */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.55 }}
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
              Real-Time Firestore Inventory
            </span>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-moss dark:text-white sm:text-4xl">
              Featured Experiences
            </h2>
          </div>
          <Link
            to="/events"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-moss hover:text-coral dark:text-stone-200 transition-colors"
          >
            View all events <ArrowRight size={15} />
          </Link>
        </div>

        <div className="mt-10">
          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : events.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="No published events yet"
              description="Organizers can publish upcoming concerts, conferences, and workshops with cover photo uploads from the Organizer Studio."
              action={
                <Link to={hostTarget} className="btn-coral">
                  Create First Event
                </Link>
              }
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {events.slice(0, 6).map((event) => (
                <EventCard key={event.eventId} event={event} />
              ))}
            </div>
          )}
        </div>
      </motion.section>

      {/* Interactive 3D Inventory Visualizer */}
      <section className="border-y border-stone-200 bg-white py-16 dark:border-moss-800 dark:bg-moss-950/60">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-coral">
              <Sparkles size={13} /> Interactive 3D Capacity Sandbox
            </span>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-moss dark:text-white">
              Watch G5 Reconciliation in Real Time
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
              Drag the sliders below to see how SEATURA’s 3D auditorium and inventory formula{' '}
              <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs dark:bg-moss-800">
                available = capacity - activeHeldSeats - confirmedSeats
              </code>{' '}
              react simultaneously without overselling.
            </p>

            <div className="mt-6 space-y-4 rounded-2xl border border-stone-200 bg-stone-50 p-5 dark:border-moss-800 dark:bg-moss-900">
              <div>
                <div className="flex justify-between text-xs font-medium">
                  <span>Active 120s Holds (Amber)</span>
                  <span className="tabular-nums font-bold text-status-warning">{simHeld} seats</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={simCapacity - simConfirmed}
                  value={simHeld}
                  onChange={(e) => setSimHeld(Number(e.target.value))}
                  aria-label="Simulated held seats"
                  className="mt-2 w-full accent-coral"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium">
                  <span>Confirmed Bookings (Moss)</span>
                  <span className="tabular-nums font-bold text-status-success">
                    {simConfirmed} seats
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={simCapacity - simHeld}
                  value={simConfirmed}
                  onChange={(e) => setSimConfirmed(Number(e.target.value))}
                  aria-label="Simulated confirmed seats"
                  className="mt-2 w-full accent-coral"
                />
              </div>

              <div className="flex items-center justify-between border-t border-stone-200 pt-3 text-xs font-semibold dark:border-moss-700">
                <span>Available Seats (Coral)</span>
                <span className="text-base text-coral tabular-nums">
                  {simCapacity - simHeld - simConfirmed} / {simCapacity}
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-stone-200 bg-white p-2.5 shadow-card dark:border-moss-700 dark:bg-moss-950">
              <EventArenaScene
                mode="detail"
                capacity={simCapacity}
                availableSeats={simCapacity - simHeld - simConfirmed}
                activeHeldSeats={simHeld}
                confirmedSeats={simConfirmed}
                className="h-[340px] w-full sm:h-[400px]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Explore by City & Category */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
              Explore Cities
            </span>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-moss dark:text-white">
              Events Across India &amp; Beyond
            </h2>
            <p className="mt-3 text-sm text-stone-600 dark:text-stone-300">
              Jump straight to concerts, tech summits, and workshops happening in your city.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              {liveStats.cities.map((city) => (
                <Link
                  key={city}
                  to={`/events?location=${encodeURIComponent(city)}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-moss transition-all hover:border-coral hover:text-coral dark:border-moss-700 dark:bg-moss-900 dark:text-stone-200"
                >
                  <MapPin size={13} className="text-coral" />
                  {city}
                </Link>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
              Browse By Interest
            </span>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-moss dark:text-white">
              Event Categories
            </h2>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {EVENT_CATEGORIES.map((category) => (
                <Link
                  key={category}
                  to={`/events?category=${encodeURIComponent(category)}`}
                  className="group flex items-center justify-between rounded-2xl border border-stone-200 bg-white px-4 py-3.5 text-xs font-semibold text-moss transition-all hover:border-coral hover:shadow-card dark:border-moss-800 dark:bg-moss-950 dark:text-stone-100"
                >
                  <span>{category}</span>
                  <ArrowRight
                    size={14}
                    className="text-stone-500 transition-transform group-hover:translate-x-1 group-hover:text-coral"
                  />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 3-Role Capabilities Explorer */}
      <section className="border-y border-stone-200 bg-white py-16 dark:border-moss-800 dark:bg-moss-950/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
                Three Distinct Workspaces
              </span>
              <h2 className="mt-2 font-serif text-3xl font-semibold text-moss dark:text-white">
                Tailored Features for Every Role
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {ROLE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveRoleTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
                    activeRoleTab === tab.id
                      ? 'bg-coral text-white shadow-coral'
                      : 'border border-stone-200 bg-stone-50 text-moss hover:border-moss dark:border-moss-700 dark:bg-moss-900 dark:text-stone-200'
                  }`}
                >
                  <tab.icon size={14} />
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="card-editorial mt-8 grid items-center gap-8 p-7 sm:p-9 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h3 className="font-serif text-2xl font-semibold text-moss dark:text-white">
                {selectedRoleData.headline}
              </h3>
              <ul className="mt-5 space-y-3">
                {selectedRoleData.points.map((pt) => (
                  <li
                    key={pt}
                    className="flex items-start gap-2.5 text-sm text-stone-600 dark:text-stone-300"
                  >
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-coral" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to={selectedRoleData.ctaTo} className="btn-coral text-xs">
                  {selectedRoleData.ctaLabel}
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-6 dark:border-moss-700 dark:bg-moss-900 lg:col-span-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-coral">
                <Bot size={16} /> Built-in Groq AI Concierge
              </div>
              <p className="mt-2 text-sm font-medium text-moss dark:text-stone-100">
                Role-aware intelligence across the entire app
              </p>
              <p className="mt-2 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                Click the <strong>SEATURA AI</strong> button in the bottom-right corner anytime. It
                adapts automatically whether you are browsing events in Hyderabad, setting up a
                venue as an Organizer, or reconciling inventory as an Admin.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
            Seamless Flow
          </span>
          <h2 className="mt-2 font-serif text-3xl font-semibold text-moss dark:text-white sm:text-4xl">
            How SEATURA Works
          </h2>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {HOW_IT_WORKS.map((item) => (
            <div key={item.step} className="card-editorial p-6">
              <span className="font-sans text-xs font-bold tracking-[0.18em] text-coral tabular-nums">
                {item.step}
              </span>
              <h3 className="mt-3 font-serif text-lg font-semibold text-moss dark:text-white">
                {item.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Five Hard-Gate Guarantees */}
      <section className="bg-moss-950 py-16 text-stone-100 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
              Built on Guarantees (G1 – G5)
            </span>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-white sm:text-4xl">
              Engineered Against Overselling
            </h2>
            <p className="mt-3 text-sm text-stone-300">
              Every reservation, QR/Card payment, cancellation, and expiry passes through
              serialized Firestore transactions.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                icon: ShieldCheck,
                code: 'G1',
                title: 'Zero Overselling',
                desc: 'Transactions serialize on events/{eventId} so held + confirmed never exceeds capacity.',
              },
              {
                icon: RefreshCw,
                code: 'G2',
                title: 'Auto-Expiring Holds',
                desc: '120s holds release seats automatically via scheduled workers and lazy pre-read cleanup.',
              },
              {
                icon: Lock,
                code: 'G3',
                title: 'Idempotent Confirm',
                desc: 'Deterministic sha256 idempotency keys ensure retries return the exact single booking.',
              },
              {
                icon: CheckCircle2,
                code: 'G4',
                title: 'Server Ownership',
                desc: 'Strict Firestore rules & server UID/role verification block cross-user tampering.',
              },
              {
                icon: Database,
                code: 'G5',
                title: 'Exact Reconciliation',
                desc: 'Admin ledger audits verify available = capacity - activeHeldSeats - confirmedSeats.',
              },
            ].map((feature) => (
              <div
                key={feature.code}
                className="rounded-2xl border border-moss-700 bg-moss-900/70 p-5"
              >
                <div className="flex items-center justify-between">
                  <feature.icon className="text-coral" size={20} />
                  <span className="font-mono text-[11px] font-bold text-coral-300">
                    {feature.code}
                  </span>
                </div>
                <h3 className="mt-4 font-serif text-base font-semibold text-white">
                  {feature.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-stone-300">{feature.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-moss-800 bg-moss-900/40 p-5">
              <div className="flex items-center gap-2 text-coral-300 text-xs font-semibold uppercase tracking-wider">
                <QrCode size={15} /> QR Checkout &amp; Passes
              </div>
              <p className="mt-2 text-xs leading-relaxed text-stone-300">
                Scannable UPI payment QR codes, demo Card/NetBanking checkout, instant gate-entry
                QR passes, and automatic refunds on cancellation.
              </p>
            </div>
            <div className="rounded-2xl border border-moss-800 bg-moss-900/40 p-5">
              <div className="flex items-center gap-2 text-coral-300 text-xs font-semibold uppercase tracking-wider">
                <Layers size={15} /> Organizer Tools
              </div>
              <p className="mt-2 text-xs leading-relaxed text-stone-300">
                Photo uploads, ticket check-in scanner, payment ledger, utilization charts, and
                CSV exports.
              </p>
            </div>
            <div className="rounded-2xl border border-moss-800 bg-moss-900/40 p-5">
              <div className="flex items-center gap-2 text-coral-300 text-xs font-semibold uppercase tracking-wider">
                <ShieldCheck size={15} /> Full Admin Oversight
              </div>
              <p className="mt-2 text-xs leading-relaxed text-stone-300">
                Reconcile all events in one click, broadcast notifications, audit logs, and full
                role/payment control.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
            Technical FAQ
          </span>
          <h2 className="mt-2 font-serif text-3xl font-semibold text-moss dark:text-white">
            Architecture &amp; Booking Questions
          </h2>
        </div>

        <div className="mt-8 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="card-editorial overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between px-6 py-4 text-left text-sm font-semibold text-moss dark:text-stone-100"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={17}
                    className={`shrink-0 text-coral transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-stone-200 px-6 py-4 text-xs leading-relaxed text-stone-600 dark:border-moss-800 dark:text-stone-300">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Host CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-card dark:border-moss-800 dark:bg-moss-950 sm:p-12 lg:flex lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-coral">
              <SeaturaIcon name="ticket" size={15} />
              For Organizers &amp; Attendees
            </span>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-moss dark:text-white">
              Ready to experience concurrency-safe ticketing?
            </h2>
            <p className="mt-3 text-sm text-stone-600 dark:text-stone-300">
              Sign up as an Attendee or Event Organizer in seconds, or explore live multi-city
              experiences now.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3 lg:mt-0">
            <Link to={hostTarget} className="btn-coral px-7 py-3.5">
              Get Started Free
            </Link>
            <Link to="/events" className="btn-secondary px-7 py-3.5">
              Browse Live Events
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
