import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import { EmptyState, ErrorBanner, SkeletonCard } from '@/components/ui/UIPrimitives';
import { listEventsApi, subscribePublishedEvents } from '@/services/events/eventService';
import { EVENT_CATEGORIES, type SeaturaEvent } from '@/types/domain';

const PAGE_SIZE = 9;

export const EventsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState<SeaturaEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [locationFilter, setLocationFilter] = useState(searchParams.get('location') || '');
  const [dateFilter, setDateFilter] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sortBy, setSortBy] = useState<'date' | 'availability' | 'price' | 'title'>('date');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setCategory(searchParams.get('category') || 'All');
    const loc = searchParams.get('location');
    if (loc !== null) setLocationFilter(loc);
  }, [searchParams]);

  useEffect(() => {
    setLoading(true);
    let active = true;
    const unsub = subscribePublishedEvents(
      async (list) => {
        if (!active) return;
        if (list.length === 0) {
          try {
            const fetched = await listEventsApi();
            if (active && fetched.length > 0) {
              setEvents(fetched);
              setError(null);
              setLoading(false);
              return;
            }
          } catch {
            // Keep snapshot list when RPC fallback isn't needed
          }
        }
        setEvents(list);
        setError(null);
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setError(err.message || 'Unable to load published events.');
        setLoading(false);
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const availableCities = useMemo(
    () => Array.from(new Set(events.map((e) => e.city).filter(Boolean))).sort(),
    [events]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const locTerm = locationFilter.trim().toLowerCase();

    const matches = events.filter((ev) => {
      if (category !== 'All' && ev.category !== category) return false;
      if (
        term &&
        !ev.title.toLowerCase().includes(term) &&
        !ev.description.toLowerCase().includes(term) &&
        !ev.organizerName.toLowerCase().includes(term) &&
        !ev.city.toLowerCase().includes(term) &&
        !ev.venue.toLowerCase().includes(term)
      ) {
        return false;
      }
      if (
        locTerm &&
        !ev.city.toLowerCase().includes(locTerm) &&
        !ev.venue.toLowerCase().includes(locTerm) &&
        !ev.country.toLowerCase().includes(locTerm) &&
        !ev.title.toLowerCase().includes(locTerm)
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
      if (sortBy === 'price') return Number(a.pricePerSeat ?? 0) - Number(b.pricePerSeat ?? 0);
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

  const updateLocationParam = (val: string) => {
    setLocationFilter(val);
    if (val.trim()) {
      searchParams.set('location', val.trim());
    } else {
      searchParams.delete('location');
    }
    setSearchParams(searchParams, { replace: true });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
          Live Firestore Directory
        </span>
        <h1 className="mt-2 font-serif text-4xl font-semibold text-moss dark:text-stone-100">
          Discover Upcoming Events
        </h1>
        <p className="mt-3 text-sm text-stone-600 dark:text-stone-400">
          Search any city (e.g. Hyderabad, Bengaluru, Mumbai) or category. Availability updates in
          real time via{' '}
          <code className="rounded bg-stone-200 px-1.5 py-0.5 text-xs dark:bg-moss-800 dark:text-stone-200">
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
              placeholder="Search title, organizer, or city…"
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

          <div className="relative">
            <MapPin
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-coral"
            />
            <input
              type="text"
              value={locationFilter}
              onChange={(e) => updateLocationParam(e.target.value)}
              placeholder="City or venue (e.g. Hyderabad)…"
              aria-label="Filter by location"
              className="input-editorial pl-9"
            />
          </div>

          <div className="relative flex items-center">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by date"
              className="input-editorial"
            />
            {!dateFilter && (
              <span className="pointer-events-none absolute left-3.5 text-xs text-stone-500 dark:text-stone-400 sm:hidden">
                Filter by date (optional)
              </span>
            )}
          </div>
        </div>

        {/* City quick pills */}
        {availableCities.length > 0 && (
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">Cities:</span>
            <button
              type="button"
              onClick={() => updateLocationParam('')}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                !locationFilter
                  ? 'bg-moss text-white dark:bg-coral dark:text-white'
                  : 'border border-stone-200 bg-stone-50 text-moss hover:border-coral dark:border-moss-700 dark:bg-moss-900 dark:text-stone-200'
              }`}
            >
              All Cities
            </button>
            {availableCities.map((city) => (
              <button
                key={city}
                type="button"
                onClick={() => updateLocationParam(city)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                  locationFilter.toLowerCase() === city.toLowerCase()
                    ? 'bg-coral text-white'
                    : 'border border-stone-200 bg-stone-50 text-moss hover:border-coral dark:border-moss-700 dark:bg-moss-900 dark:text-stone-200'
                }`}
              >
                {city}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-4 dark:border-moss-800">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-moss dark:text-stone-200">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 accent-coral"
            />
            Show available seats only
          </label>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-stone-600 dark:text-stone-400 tabular-nums">
              {filtered.length} event(s)
            </span>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'date' | 'availability' | 'price' | 'title')
              }
              aria-label="Sort events"
              className="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-moss focus:border-coral focus:outline-none dark:border-moss-700 dark:bg-moss-900 dark:text-stone-100"
            >
              <option value="date">Sort by Date</option>
              <option value="availability">Most Available</option>
              <option value="price">Lowest Price</option>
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
            description="No published events matched your current city or search filters."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory('All');
                  setDateFilter('');
                  setOnlyAvailable(false);
                  setLocationFilter('');
                  setSearchParams({}, { replace: true });
                }}
                className="btn-secondary"
              >
                Reset All Filters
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
