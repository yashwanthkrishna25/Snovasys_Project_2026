import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import { StatusBadge } from '@/components/ui/UIPrimitives';
import { useAuth } from '@/contexts/AuthContext';
import { toggleSavedEventApi } from '@/services/booking/bookingService';
import type { SeaturaEvent } from '@/types/domain';
import { isEventBookingClosed } from '@/utils/seatLayout';
import {
  getSessionSavedIds,
  setSessionSavedIds,
  toggleSessionSavedId,
} from '@/utils/savedEventsSession';
import { prefetchRoute } from '@/utils/routePrefetch';

export function formatSeatPrice(price?: number, currency = 'INR'): string {
  const val = Number(price ?? 0);
  if (val <= 0) return 'Free';
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '₹';
  return `${symbol}${val.toLocaleString()}`;
}

export const EventCard: React.FC<{ event: SeaturaEvent }> = ({ event }) => {
  const { user, profile, refreshProfile } = useAuth();
  const [savingHeart, setSavingHeart] = useState(false);
  const [localSaved, setLocalSaved] = useState<boolean>(() => {
    const inProfile = Boolean(profile?.savedEventIds?.includes(event.eventId));
    const inSession = getSessionSavedIds(user?.uid).includes(event.eventId);
    return inProfile || inSession;
  });

  useEffect(() => {
    const syncFromSources = () => {
      const profileIds = profile?.savedEventIds;
      const sessionIds = getSessionSavedIds(user?.uid);
      if (profileIds) {
        setLocalSaved(profileIds.includes(event.eventId) || sessionIds.includes(event.eventId));
      } else {
        setLocalSaved(sessionIds.includes(event.eventId));
      }
    };
    syncFromSources();
    window.addEventListener('seatura-saved-change', syncFromSources);
    return () => window.removeEventListener('seatura-saved-change', syncFromSources);
  }, [profile?.savedEventIds, user?.uid, event.eventId]);

  const closed = isEventBookingClosed(event);
  const available = Math.max(
    0,
    event.capacity - (event.activeHeldSeats ?? 0) - (event.confirmedSeats ?? 0)
  );
  const fillPct =
    event.capacity > 0
      ? Math.min(
          100,
          Math.round(
            (((event.confirmedSeats ?? 0) + (event.activeHeldSeats ?? 0)) / event.capacity) * 100
          )
        )
      : 0;

  const handleToggleSave = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (savingHeart) return;

    const optimisticNext = !localSaved;
    setLocalSaved(optimisticNext);
    toggleSessionSavedId(event.eventId, user?.uid);

    if (!user) return;
    setSavingHeart(true);
    try {
      const res = await toggleSavedEventApi(event.eventId);
      setSessionSavedIds(res.savedEventIds, user.uid);
      await refreshProfile();
    } catch {
      // Keep optimistic session state even if network glitches
    } finally {
      setSavingHeart(false);
    }
  };

  return (
    <article className="card-editorial group flex flex-col overflow-hidden hover:-translate-y-1 hover:shadow-card-hover">
      <div className="relative h-52 overflow-hidden bg-moss-950">
        <img
          src={event.coverImage}
          alt={event.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-moss-950/75 via-transparent to-transparent" />
        <div className="absolute left-3.5 top-3.5 flex items-center gap-2">
          <span className="rounded-full bg-[#111611]/90 border border-moss-700 px-3 py-1 text-[11px] font-semibold tracking-wide text-stone-100 shadow-sm backdrop-blur-sm">
            {event.category}
          </span>
          <span className="rounded-full bg-moss-950/90 border border-moss-700 px-3 py-1 text-[11px] font-semibold text-white tabular-nums backdrop-blur-sm">
            {formatSeatPrice(event.pricePerSeat, event.currency)}
          </span>
        </div>
        <div className="absolute right-3.5 top-3.5 flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleSave}
            disabled={savingHeart}
            aria-pressed={localSaved}
            aria-label={localSaved ? 'Remove from saved events' : 'Save event'}
            className={`flex h-8 w-8 items-center justify-center rounded-full border shadow-md backdrop-blur-sm transition-all duration-200 hover:scale-110 ${
              localSaved
                ? 'border-coral bg-coral text-white shadow-coral'
                : 'border-moss-700 bg-[#0D110E]/90 text-stone-200 hover:border-coral hover:text-coral'
            }`}
          >
            <Heart
              size={15}
              className={
                localSaved ? 'fill-white text-white' : 'fill-black/70 text-stone-200'
              }
            />
          </button>
          <StatusBadge
            status={closed ? 'closed' : event.status}
            className="bg-[#0D110E]/90 backdrop-blur-sm"
          />
        </div>
        <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-xs text-stone-100">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <SeaturaIcon name="calendar" size={14} className="text-coral-300" />
            {event.eventDate} &bull; {event.startTime}
          </span>
          <span className="tabular-nums font-semibold">
            {available} / {event.capacity} open
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-serif text-xl font-semibold text-moss dark:text-stone-100 line-clamp-2 group-hover:text-coral transition-colors">
          {event.title}
        </h3>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-400">
          <SeaturaIcon name="location" size={14} className="text-coral shrink-0" />
          <span className="truncate">
            {event.venue}, {event.city}
          </span>
        </p>

        {/* Live utilization bar */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-stone-600 dark:text-stone-400 tabular-nums">
            <span>
              Confirmed: {event.confirmedSeats} &bull; Held: {event.activeHeldSeats}
            </span>
            <span>{fillPct}% reserved</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-moss-800">
            <div
              className="h-full rounded-full bg-coral transition-all duration-500"
              style={{ width: `${fillPct}%` }}
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-stone-200 pt-4 dark:border-moss-800">
          <span className="text-xs text-stone-600 dark:text-stone-400 truncate pr-2">
            By {event.organizerName}
          </span>
          <Link
            to={`/events/${event.eventId}`}
            onMouseEnter={() => prefetchRoute(`/events/${event.eventId}`)}
            onFocus={() => prefetchRoute(`/events/${event.eventId}`)}
            className="btn-primary py-2 px-4 text-xs shrink-0"
          >
            View Details
          </Link>
        </div>
      </div>
    </article>
  );
};
