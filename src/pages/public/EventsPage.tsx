import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EventCard } from '@/components/events/EventCard';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import { EmptyState, ErrorBanner, SkeletonCard } from '@/components/ui/UIPrimitives';
import { subscribePublishedEvents } from '@/services/events/eventService';
import { EVENT_CATEGORIES, type SeaturaEvent } from '@/types/domain';

const PAGE_SIZE = 9;

export const EventsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState<SeaturaEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [locationFilter, setLocationFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sortBy, setSortBy] = useState<'date' | 'availability' | 'title'>('date');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    const paramCat = searchParams.get('category');
    if (paramCat) setCategory(paramCat);
  }, [searchParams]);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribePublishedEvents(
      (list) => {
        setEvents(list);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to load published events.');
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const locTerm = locationFilter.trim().toLowerCase();

    const matches = events.filter((ev) => {
      if (category !== 'All' && ev.category !== category) return false;
      if (
        term &&
        !ev.title.toLowerCase().includes(term) &&
        !ev.description.toLowerCase().includes(term) &&
        !ev.organizerName.toLowerCase().includes(term)
      ) {
        return false;
      }
      if (
        locTerm &&
        !ev.city.toLowerCase().includes(locTerm) &&
        !ev.venue.toLowerCase().includes(locTerm) &&
        !ev.country.toLowerCase().includes(locTerm)
      ) {
        return false;
      }
      if (dateFilter && ev.eventDate !== dateFilter) return false;
      const avail = Math.max(0, ev.capacity - (ev.activeHeldSeats ?? 0) - (ev.confirmedSeats ?? 0));
      if (onlyAvailable && avail <= 0) return false;
      return true;
    });

    matches.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'availability') {
        const availA = a.capacity - a.activeHeldSeats - a.confirmedSeats;
        const availB = b.capacity - b.activeHeldSeats - b.confirmedSeats;
        return availB - availA;
      }
      return a.eventDate.localeCompare(b.eventDate);
    });

    return matches;
  }, [events, search, category, locationFilter, dateFilter, onlyAvailable, sortBy]);

  const visibleEvents = filtered.slice(0, visibleCount);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
          Live Firestore Directory
        </span>
        <h1 className="mt-2 font-serif text-4xl font-semibold text-moss">
          Discover Upcoming Events
        </h1>
        <p className="mt-3 text-sm text-stone-600">
          Availability updates in real time using{' '}
          <code className="rounded bg-stone-200 px-1.5 py-0.5 text-xs">
            capacity - activeHeldSeats - confirmedSeats
          </code>
          .
        </p>
      </div>

      {/* Filters bar */}
      <div className="card-editorial mt-8 p-5">
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500">
              <SeaturaIcon name="search" size={16} />
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by event title or organizer…"
              aria-label="Search events"
              className="input-editorial pl-10"
            />
          </div>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              if (e.target.value === 'All') {
                searchParams.delete('category');
              } else {
                searchParams.set('category', e.target.value);
              }
              setSearchParams(searchParams, { replace: true });
            }}
            aria-label="Filter by category"
            className="input-editorial"
          >
            <option value="All">All Categories</option>
            {EVENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            placeholder="City or venue…"
            aria-label="Filter by location"
            className="input-editorial"
          />

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by date"
            className="input-editorial"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-moss">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 accent-coral"
            />
            Show available seats only
          </label>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-stone-600 tabular-nums">{filtered.length} event(s)</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'date' | 'availability' | 'title')}
              aria-label="Sort events"
              className="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-moss focus:border-coral focus:outline-none"
            >
              <option value="date">Sort by Date</option>
              <option value="availability">Most Available</option>
              <option value="title">Alphabetical</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-6">
          <ErrorBanner message={error} />
        </div>
      )}

      <div className="mt-8">
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : visibleEvents.length === 0 ? (
          <EmptyState
            icon="search"
            title="No matching events"
            description="Try clearing one of your filters or exploring a different category."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory('All');
                  setLocationFilter('');
                  setDateFilter('');
                  setOnlyAvailable(false);
                }}
                className="btn-secondary"
              >
                Reset Filters
              </button>
            }
          />
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {visibleEvents.map((ev) => (
                <EventCard key={ev.eventId} event={ev} />
              ))}
            </div>

            {visibleCount < filtered.length && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="btn-secondary px-8"
                >
                  Load More Events
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

