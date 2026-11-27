import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, Lock, RefreshCw, Layers } from 'lucide-react';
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
    title: 'Discover an event',
    desc: 'Explore curated concerts, summits, and cultural experiences with live Firestore availability.',
  },
  {
    step: '02',
    title: 'Choose your seats',
    desc: 'Inspect venue capacity in interactive 3D and pick an exact integer seat quantity.',
  },
  {
    step: '03',
    title: 'Secure a temporary hold',
    desc: 'An atomic Firestore transaction locks your seats for a 120-second countdown window.',
  },
  {
    step: '04',
    title: 'Confirm your booking',
    desc: 'Idempotent confirmation converts your hold into a guaranteed booking reference.',
  },
  {
    step: '05',
    title: 'Enjoy the experience',
    desc: 'Access verified booking details anytime from your personal SEATURA dashboard.',
  },
];

export const HomePage: React.FC = () => {
  const { role } = useAuth();
  const location = useLocation();
  const [events, setEvents] = useState<SeaturaEvent[]>([]);
  const [loading, setLoading] = useState(true);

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

  const hostTarget =
    role === 'organizer' || role === 'admin' ? '/organizer/events/create' : '/register';

  return (
    <div className="overflow-x-hidden">
      {/* Hero Section */}
      <section className="relative ambient-coral-glow border-b border-stone-200/80">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-6"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-coral-200 bg-coral-50 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-coral-700">
              <span className="h-1.5 w-1.5 rounded-full bg-coral" />
              Concurrency-Safe Reservations
            </span>

            <h1 className="mt-6 font-serif text-4xl font-semibold leading-[1.08] text-moss sm:text-5xl lg:text-6xl">
              Find Your Moment.{' '}
              <span className="block text-moss/90">
                Reserve Your <span className="italic text-coral">Experience.</span>
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-stone-600 sm:text-lg">
              Discover extraordinary events, secure your seats in seconds, and make every moment
              count. Backed by atomic Firestore transactions so every seat is genuinely yours.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/events" className="btn-coral px-7 py-3.5 text-sm">
                Explore Events
                <ArrowRight size={16} />
              </Link>
              <Link to={hostTarget} className="btn-secondary px-7 py-3.5 text-sm">
                Host an Event
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-stone-200 pt-6">
              <div>
                <p className="font-sans text-lg font-bold text-moss tabular-nums">120s</p>
                <p className="text-xs text-stone-600">Guaranteed hold window</p>
              </div>
              <div>
                <p className="font-sans text-lg font-bold text-moss tabular-nums">0%</p>
                <p className="text-xs text-stone-600">Oversell tolerance</p>
              </div>
              <div>
                <p className="font-sans text-lg font-bold text-moss tabular-nums">100%</p>
                <p className="text-xs text-stone-600">Idempotent confirm</p>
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
                className="h-[360px] w-full sm:h-[430px]"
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
              Live Curated Lineup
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
              description="Organizers can publish upcoming concerts, conferences, and workshops from the Organizer Studio. Register or sign in to create the first live event."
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

      {/* Categories */}
      <section className="border-y border-stone-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
              Browse By Interest
            </span>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-moss">
              Event Categories
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {EVENT_CATEGORIES.map((category) => (
              <Link
                key={category}
                to={`/events?category=${encodeURIComponent(category)}`}
                className="group flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 px-5 py-4 text-sm font-medium text-moss transition-all hover:border-coral hover:bg-white hover:shadow-card"
              >
                <span>{category}</span>
                <ArrowRight
                  size={15}
                  className="text-stone-500 transition-transform group-hover:translate-x-1 group-hover:text-coral"
                />
              </Link>
            ))}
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

      {/* Engineering Trust & Guarantees */}
      <section className="bg-moss-950 py-16 text-stone-100 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
              Built on Guarantees
            </span>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-white sm:text-4xl">
              Engineered Against Overselling
            </h2>
            <p className="mt-3 text-sm text-stone-300">
              Every reservation passes through serialized Firestore transactions and Cloud Functions.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: ShieldCheck,
                title: 'Zero Overselling',
                desc: 'All seat holds and confirmations serialize on the event inventory document inside atomic transactions.',
              },
              {
                icon: RefreshCw,
                title: 'Auto-Expiring Holds',
                desc: 'Both scheduled workers and lazy pre-read cleanup release expired 120-second holds exactly once.',
              },
              {
                icon: Lock,
                title: 'Idempotent Confirm',
                desc: 'Client-persisted idempotency keys hashed server-side prevent duplicate bookings across network retries.',
              },
              {
                icon: Layers,
                title: 'Live Reconciliation',
                desc: 'Available seats always reconcile to capacity minus active holds minus confirmed bookings.',
              },
            ].map((feature) => (
              <div
                key={feature.title}
                className="rounded-2xl border border-moss-700 bg-moss-900/70 p-6"
              >
                <feature.icon className="text-coral" size={22} />
                <h3 className="mt-4 font-serif text-lg font-semibold text-white">
                  {feature.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-stone-300">{feature.desc}</p>
              </div>
            ))}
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
              Publish events with fixed capacities, monitor live hold activity, and rely on automated
              inventory integrity.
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

