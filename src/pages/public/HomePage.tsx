import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Layers,
  Lock,
  MapPin,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { EventArenaScene } from '@/components/three/EventArenaScene';
import { EmptyState, SkeletonCard } from '@/components/ui/UIPrimitives';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import { useAuth } from '@/contexts/AuthContext';
import { subscribePublishedEvents } from '@/services/events/eventService';
import { EVENT_CATEGORIES, type SeaturaEvent } from '@/types/domain';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Discover by City',
    desc: 'Search live events in Hyderabad, Bengaluru, Mumbai, or any city with real-time Firestore availability.',
  },
  {
    step: '02',
    title: 'Inspect 3D Capacity',
    desc: 'Preview venue seating proportions in Three.js and pick an exact integer seat quantity.',
  },
  {
    step: '03',
    title: 'Lock a 120s Hold',
    desc: 'An atomic Firestore transaction reserves your seats with a visible 2-minute countdown.',
  },
  {
    step: '04',
    title: 'Pay via QR / Card',
    desc: 'Confirm idempotently with UPI QR Code, Card, or Wallet — network retries never duplicate bookings.',
  },
  {
    step: '05',
    title: 'Instant E-Ticket Pass',
    desc: 'Receive a scannable booking QR pass, payment receipt, and instant cancellation protection.',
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
    const openSeats = events.reduce(
      (sum, ev) =>
        sum + Math.max(0, ev.capacity - (ev.activeHeldSeats ?? 0) - (ev.confirmedSeats ?? 0)),
      0
    );
    const cities = Array.from(new Set(events.map((e) => e.city).filter(Boolean)));
    return {
      eventCount: events.length,
      openSeats,
      cityCount: cities.length,
      cities: cities.length > 0 ? cities : FEATURED_CITIES,
    };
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

  return (
    <div className="overflow-x-hidden">
      {/* Hero Section */}
      <section className="relative ambient-coral-glow border-b border-stone-200/80">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-6"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-coral-200 bg-coral-50 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-coral-700">
              <span className="h-1.5 w-1.5 rounded-full bg-coral" />
              Snovasys Challenge &bull; Transactional Booking
            </span>

            <h1 className="mt-5 font-serif text-4xl font-semibold leading-[1.08] text-moss sm:text-5xl lg:text-6xl">
              Find Your Moment.{' '}
              <span className="block text-moss/90">
                Reserve Your <span className="italic text-coral">Experience.</span>
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-600 sm:text-lg">
              Discover extraordinary concerts, summits, and workshops by city. Lock seats for 120
              seconds, confirm via QR or Card idempotently, and never face overselling.
            </p>

            {/* Instant Location / Event Search Bar */}
            <form
              onSubmit={handleHeroSearch}
              className="mt-6 flex flex-col gap-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-card sm:flex-row"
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
                  className="w-full rounded-xl bg-transparent py-2.5 pl-10 pr-3 text-sm text-moss placeholder:text-stone-500 focus:outline-none"
                />
              </div>
              <button type="submit" className="btn-coral rounded-xl px-5 py-2.5 text-xs">
                <Search size={15} />
                Find Events
              </button>
            </form>

            {/* Quick City Filter Pills */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-stone-500 font-medium">Popular cities:</span>
              {FEATURED_CITIES.map((city) => (
                <Link
                  key={city}
                  to={`/events?location=${encodeURIComponent(city)}`}
                  className="rounded-full border border-stone-200 bg-white px-3 py-1 font-medium text-moss transition-colors hover:border-coral hover:text-coral"
                >
                  {city}
                </Link>
              ))}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <Link to="/events" className="btn-primary px-7 py-3.5 text-sm">
                Explore All Events
                <ArrowRight size={16} />
              </Link>
              <Link to={hostTarget} className="btn-secondary px-7 py-3.5 text-sm">
                Host an Event
              </Link>
            </div>

            <div className="mt-9 grid grid-cols-3 gap-4 border-t border-stone-200 pt-6">
              <div>
                <p className="font-sans text-lg font-bold text-moss tabular-nums">
                  {liveStats.eventCount > 0 ? liveStats.eventCount : 'Live'}
                </p>
                <p className="text-xs text-stone-600">Published events</p>
              </div>
              <div>
                <p className="font-sans text-lg font-bold text-moss tabular-nums">
                  {liveStats.openSeats > 0 ? liveStats.openSeats : '120s'}
                </p>
                <p className="text-xs text-stone-600">
                  {liveStats.openSeats > 0 ? 'Live open seats' : 'Hold lock window'}
                </p>
              </div>
              <div>
                <p className="font-sans text-lg font-bold text-moss tabular-nums">0%</p>
                <p className="text-xs text-stone-600">Oversell tolerance</p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <div className="relative rounded-3xl border border-stone-200 bg-white p-2.5 shadow-card-hover">
              <EventArenaScene
                mode="hero"
                capacity={120}
                availableSeats={82}
                activeHeldSeats={10}
                confirmedSeats={28}
                className="h-[360px] w-full sm:h-[440px]"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Featured Events */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
              Real-Time Firestore Inventory
            </span>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-moss sm:text-4xl">
              Featured Experiences
            </h2>
          </div>
          <Link
            to="/events"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-moss hover:text-coral transition-colors"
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
      </section>

      {/* Explore by City & Category */}
      <section className="border-y border-stone-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
                Explore Cities
              </span>
              <h2 className="mt-2 font-serif text-3xl font-semibold text-moss">
                Events Across India &amp; Beyond
              </h2>
              <p className="mt-3 text-sm text-stone-600">
                Jump straight to concerts, tech summits, and workshops happening in your city.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                {liveStats.cities.map((city) => (
                  <Link
                    key={city}
                    to={`/events?location=${encodeURIComponent(city)}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-4 py-2 text-xs font-semibold text-moss transition-all hover:border-coral hover:bg-white hover:text-coral"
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
              <h2 className="mt-2 font-serif text-3xl font-semibold text-moss">
                Event Categories
              </h2>
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {EVENT_CATEGORIES.map((category) => (
                  <Link
                    key={category}
                    to={`/events?category=${encodeURIComponent(category)}`}
                    className="group flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3.5 text-xs font-semibold text-moss transition-all hover:border-coral hover:bg-white hover:shadow-card"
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
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
            Seamless Flow
          </span>
          <h2 className="mt-2 font-serif text-3xl font-semibold text-moss sm:text-4xl">
            How SEATURA Works
          </h2>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {HOW_IT_WORKS.map((item) => (
            <div key={item.step} className="card-editorial p-6">
              <span className="font-sans text-xs font-bold tracking-[0.18em] text-coral tabular-nums">
                {item.step}
              </span>
              <h3 className="mt-3 font-serif text-lg font-semibold text-moss">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-stone-600">{item.desc}</p>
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

          {/* Role capabilities summary */}
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-moss-800 bg-moss-900/40 p-5">
              <div className="flex items-center gap-2 text-coral-300 text-xs font-semibold uppercase tracking-wider">
                <QrCode size={15} /> Attendee Experience
              </div>
              <p className="mt-2 text-xs leading-relaxed text-stone-300">
                City search, 3D venue preview, 120s holds, UPI QR / Card / NetBanking checkout,
                scannable e-tickets, payment receipts, and instant cancellations.
              </p>
            </div>
            <div className="rounded-2xl border border-moss-800 bg-moss-900/40 p-5">
              <div className="flex items-center gap-2 text-coral-300 text-xs font-semibold uppercase tracking-wider">
                <Layers size={15} /> Organizer Studio
              </div>
              <p className="mt-2 text-xs leading-relaxed text-stone-300">
                Create &amp; edit events with local photo upload, ticket pricing, safe capacity
                controls, booking ledgers, utilization analytics, and payment revenue tracking.
              </p>
            </div>
            <div className="rounded-2xl border border-moss-800 bg-moss-900/40 p-5">
              <div className="flex items-center gap-2 text-coral-300 text-xs font-semibold uppercase tracking-wider">
                <ShieldCheck size={15} /> Admin Control
              </div>
              <p className="mt-2 text-xs leading-relaxed text-stone-300">
                Full user &amp; organizer role management, event publishing, payment ledger,
                server-side inventory reconciliation, audit logs, and system settings.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Host CTA */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-card sm:p-12 lg:flex lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-coral">
              <SeaturaIcon name="ticket" size={15} />
              For Organizers
            </span>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-moss">
              Ready to host your next sold-out experience?
            </h2>
            <p className="mt-3 text-sm text-stone-600">
              Upload cover photography, configure ticket pricing, track QR &amp; Card payments, and
              rely on automated inventory integrity.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3 lg:mt-0">
            <Link to={hostTarget} className="btn-coral px-7 py-3.5">
              Host an Event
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
