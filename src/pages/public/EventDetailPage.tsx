import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Minus, Plus, ShieldCheck, Sparkles } from 'lucide-react';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { formatSeatPrice } from '@/components/events/EventCard';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import { EventArenaScene } from '@/components/three/EventArenaScene';
import { ErrorBanner, StatusBadge } from '@/components/ui/UIPrimitives';
import { useAuth } from '@/contexts/AuthContext';
import { createHoldApi } from '@/services/booking/bookingService';
import { getLiveAvailabilityApi, subscribeEventById } from '@/services/events/eventService';
import type { SeaturaEvent } from '@/types/domain';

export const EventDetailPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [event, setEvent] = useState<SeaturaEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seatInput, setSeatInput] = useState('1');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!eventId) return;
    setLoading(true);
    // Trigger lazy expired-hold cleanup on server when opening detail page
    getLiveAvailabilityApi(eventId).catch(() => undefined);

    const unsub = subscribeEventById(
      eventId,
      (ev) => {
        setEvent(ev);
        setLoading(false);
        if (!ev) setError('Event not found.');
        else setError(null);
      },
      (err) => {
        setError(err.message || 'Unable to load event.');
        setLoading(false);
      }
    );
    return unsub;
  }, [eventId]);

  if (loading) {
    return <SeaturaLoader label="Loading venue and live seat inventory…" className="py-24" />;
  }

  if (error || !event) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorBanner message={error || 'Event could not be found.'} />
        <Link to="/events" className="btn-secondary mt-6">
          Back to Events
        </Link>
      </div>
    );
  }

  const availableSeats = Math.max(
    0,
    event.capacity - (event.activeHeldSeats ?? 0) - (event.confirmedSeats ?? 0)
  );

  const parsedNumber = Number(seatInput);
  const isValidQty =
    seatInput.trim() !== '' &&
    Number.isInteger(parsedNumber) &&
    parsedNumber >= 1 &&
    parsedNumber <= availableSeats;

  const handleHoldSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError(null);

    if (!user) {
      navigate('/login', { state: { from: `/events/${event.eventId}` } });
      return;
    }

    if (!isValidQty) {
      setBookingError(
        availableSeats <= 0
          ? 'No seats are currently available for this event.'
          : `Enter a whole number between 1 and ${availableSeats}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const { hold } = await createHoldApi(event.eventId, parsedNumber);
      navigate(`/checkout/${hold.holdId}`);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Could not reserve seats. Please try again.';
      setBookingError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Cover Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-stone-200 bg-moss-950 shadow-card">
        <img
          src={event.coverImage}
          alt={event.title}
          className="h-64 w-full object-cover opacity-80 sm:h-80 lg:h-96"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-moss-950 via-moss-950/40 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-10 text-white">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full bg-coral px-3 py-1 text-xs font-semibold">
              {event.category}
            </span>
            <StatusBadge status={event.status} className="bg-white/95 dark:bg-moss-950/90" />
          </div>
          <h1 className="mt-3 font-serif text-3xl font-semibold sm:text-5xl">{event.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-5 text-sm text-stone-200">
            <span className="inline-flex items-center gap-1.5">
              <SeaturaIcon name="calendar" size={16} className="text-coral" />
              {event.eventDate} &bull; {event.startTime} – {event.endTime}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <SeaturaIcon name="location" size={16} className="text-coral" />
              {event.venue}, {event.city}, {event.country}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <SeaturaIcon name="user" size={16} className="text-coral" />
              Hosted by {event.organizerName}
            </span>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-7">
          <section className="card-editorial p-6 sm:p-8">
            <h2 className="font-serif text-2xl font-semibold text-moss">About This Event</h2>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-stone-600">
              {event.description}
            </p>
            {event.highlights && event.highlights.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-stone-200 pt-4 dark:border-moss-800">
                {event.highlights.map((h) => (
                  <span
                    key={h}
                    className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-moss dark:bg-moss-800 dark:text-stone-100"
                  >
                    <Sparkles size={12} className="text-coral" />
                    {h}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="card-editorial p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-moss">
                  3D Auditorium Capacity View
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  Visualizes real-time capacity proportions. Quantity-based reservations are
                  committed transactionally in Firestore.
                </p>
              </div>
            </div>
            <div className="mt-5">
              <EventArenaScene
                mode="detail"
                capacity={event.capacity}
                availableSeats={availableSeats}
                activeHeldSeats={event.activeHeldSeats}
                confirmedSeats={event.confirmedSeats}
                className="h-[340px] w-full sm:h-[380px]"
              />
            </div>
          </section>
        </div>

        {/* Sticky Reservation Panel */}
        <aside className="lg:col-span-5">
          <div className="card-editorial sticky top-24 p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-stone-200 pb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-500">
                  Live Inventory
                </p>
                <p className="mt-1 font-serif text-3xl font-semibold text-moss tabular-nums">
                  {availableSeats}{' '}
                  <span className="font-sans text-sm font-normal text-stone-600">
                    / {event.capacity} seats open
                  </span>
                </p>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-coral-50 text-coral">
                <SeaturaIcon name="ticket" size={24} />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 rounded-2xl bg-stone-50 p-3 text-center tabular-nums">
              <div>
                <p className="text-[11px] text-stone-500">Per Seat</p>
                <p className="text-sm font-semibold text-moss">
                  {formatSeatPrice(event.pricePerSeat, event.currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-stone-500">Capacity</p>
                <p className="text-sm font-semibold text-moss">{event.capacity}</p>
              </div>
              <div>
                <p className="text-[11px] text-stone-500">Held</p>
                <p className="text-sm font-semibold text-status-warning">{event.activeHeldSeats}</p>
              </div>
              <div>
                <p className="text-[11px] text-stone-500">Confirmed</p>
                <p className="text-sm font-semibold text-status-success">{event.confirmedSeats}</p>
              </div>
            </div>

            {isValidQty && Number(event.pricePerSeat ?? 0) > 0 && (
              <div className="mt-4 flex items-center justify-between rounded-xl border border-coral-200 bg-coral-50 px-4 py-2.5 text-xs dark:border-coral/30 dark:bg-coral/15">
                <span className="font-medium text-moss dark:text-stone-100">
                  Estimated Total ({parsedNumber} seat{parsedNumber > 1 ? 's' : ''})
                </span>
                <span className="font-bold text-coral-700 dark:text-coral-300 tabular-nums">
                  {formatSeatPrice(parsedNumber * Number(event.pricePerSeat ?? 0), event.currency)}
                </span>
              </div>
            )}

            <form onSubmit={handleHoldSubmit} noValidate className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="seat-quantity"
                  className="block text-xs font-semibold uppercase tracking-wider text-moss dark:text-stone-200"
                >
                  Select Seat Quantity
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease seat quantity"
                    disabled={availableSeats <= 0 || Number(seatInput) <= 1}
                    onClick={() => {
                      const curr = Number.isInteger(Number(seatInput)) ? Number(seatInput) : 1;
                      setSeatInput(String(Math.max(1, curr - 1)));
                    }}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-white text-moss hover:border-moss disabled:opacity-40 dark:border-moss-700 dark:bg-moss-900 dark:text-stone-100 dark:hover:border-coral"
                  >
                    <Minus size={16} />
                  </button>
                  <input
                    id="seat-quantity"
                    type="number"
                    min={1}
                    max={Math.max(1, availableSeats)}
                    step={1}
                    value={seatInput}
                    onChange={(e) => setSeatInput(e.target.value)}
                    disabled={availableSeats <= 0}
                    className="input-editorial text-center text-base font-semibold tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label="Increase seat quantity"
                    disabled={availableSeats <= 0 || Number(seatInput) >= availableSeats}
                    onClick={() => {
                      const curr = Number.isInteger(Number(seatInput)) ? Number(seatInput) : 0;
                      setSeatInput(String(Math.min(availableSeats, curr + 1)));
                    }}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-white text-moss hover:border-moss disabled:opacity-40 dark:border-moss-700 dark:bg-moss-900 dark:text-stone-100 dark:hover:border-coral"
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>

              {bookingError && <ErrorBanner message={bookingError} />}

              <button
                type="submit"
                disabled={submitting || availableSeats <= 0 || event.status !== 'published'}
                className="btn-coral w-full py-3.5 text-sm"
              >
                {submitting
                  ? 'Reserving Hold…'
                  : availableSeats <= 0
                    ? 'Sold Out'
                    : user
                      ? 'Place 2-Minute Hold'
                      : 'Sign In to Reserve Seats'}
              </button>
            </form>

            <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-stone-50 p-3.5 text-xs text-stone-600">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-status-success" />
              <p>
                Holds lock inventory for 120 seconds via a serialized Firestore transaction. Unconfirmed
                holds release automatically.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

