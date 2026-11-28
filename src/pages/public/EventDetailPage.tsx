import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Lock, Minus, Plus, ShieldCheck, Sparkles, X } from 'lucide-react';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { formatSeatPrice } from '@/components/events/EventCard';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import { EventArenaScene } from '@/components/three/EventArenaScene';
import { CountdownTimer, ErrorBanner, StatusBadge } from '@/components/ui/UIPrimitives';
import { useAuth } from '@/contexts/AuthContext';
import { createHoldApi } from '@/services/booking/bookingService';
import { getLiveAvailabilityApi, subscribeEventById } from '@/services/events/eventService';
import type { SeaturaEvent } from '@/types/domain';
import { generateSeatLabels, isEventBookingClosed } from '@/utils/seatLayout';

export const EventDetailPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [event, setEvent] = useState<SeaturaEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seatInput, setSeatInput] = useState('1');
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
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

  // Automatically drop any selected seat if another user locks or confirms it live
  useEffect(() => {
    if (!event) return;
    const blocked = new Set([...(event.heldSeatIds ?? []), ...(event.confirmedSeatIds ?? [])]);
    setSelectedSeats((prev) => {
      const next = prev.filter((id) => !blocked.has(id));
      if (next.length !== prev.length && next.length > 0) {
        setSeatInput(String(next.length));
      }
      return next;
    });
  }, [event]);

  const allInteractiveLabels = useMemo(
    () => (event ? generateSeatLabels(event.capacity) : []),
    [event]
  );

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

  const bookingClosed = isEventBookingClosed(event);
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

  const handleToggleSeat = (seatId: string) => {
    if (bookingClosed || availableSeats <= 0) return;
    const blocked = new Set([...(event.heldSeatIds ?? []), ...(event.confirmedSeatIds ?? [])]);
    if (blocked.has(seatId)) return;

    setBookingError(null);
    setSelectedSeats((prev) => {
      const exists = prev.includes(seatId);
      const next = exists ? prev.filter((s) => s !== seatId) : [...prev, seatId];
      if (next.length > availableSeats) {
        setBookingError(`Only ${availableSeats} seat(s) currently available.`);
        return prev;
      }
      if (next.length > 0) {
        setSeatInput(String(next.length));
      }
      return next;
    });
  };

  const handleQuantityChange = (nextVal: string) => {
    setSeatInput(nextVal);
    setSelectedSeats([]);
  };

  const handleAutoPickSeats = () => {
    if (!isValidQty || bookingClosed) return;
    const blocked = new Set([...(event.heldSeatIds ?? []), ...(event.confirmedSeatIds ?? [])]);
    const open = allInteractiveLabels.filter((id) => !blocked.has(id));
    if (open.length < parsedNumber) {
      setBookingError(`Select quantity directly or pick up to ${open.length} seats in 3D view.`);
      return;
    }
    setSelectedSeats(open.slice(0, parsedNumber));
    setBookingError(null);
  };

  const effectiveSeatCount = selectedSeats.length > 0 ? selectedSeats.length : parsedNumber;

  const handleHoldSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError(null);

    if (bookingClosed) {
      setBookingError('Bookings for this event are closed.');
      return;
    }

    if (!user) {
      navigate('/login', { state: { from: `/events/${event.eventId}` } });
      return;
    }

    if (selectedSeats.length === 0 && !isValidQty) {
      setBookingError(
        availableSeats <= 0
          ? 'No seats are currently available for this event.'
          : `Select seats in the 3D auditorium or enter a whole number between 1 and ${availableSeats}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const { hold } = await createHoldApi(
        event.eventId,
        effectiveSeatCount,
        selectedSeats.length > 0 ? selectedSeats : undefined
      );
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
      <div className="mt-8 sm:mt-10 grid gap-6 sm:gap-8 lg:grid-cols-12">
        <div className="min-w-0 w-full space-y-6 sm:space-y-8 lg:col-span-7">
          <section className="card-editorial p-4 sm:p-8 min-w-0">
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
                  3D Auditorium Hall &amp; First-Person Seat View
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  Preview your exact first-person view from any seat, inspect the full 3D Hall, or
                  switch to 2D Theater Map to lock seats atomically for 120s.
                </p>
              </div>
            </div>
            <div className="mt-5">
              <EventArenaScene
                mode="detail"
                eventTitle={event.title}
                capacity={event.capacity}
                availableSeats={availableSeats}
                activeHeldSeats={event.activeHeldSeats}
                confirmedSeats={event.confirmedSeats}
                heldSeatIds={event.heldSeatIds ?? []}
                confirmedSeatIds={event.confirmedSeatIds ?? []}
                selectedSeats={selectedSeats}
                interactive={!bookingClosed && availableSeats > 0}
                defaultView="2d"
                onToggleSeat={handleToggleSeat}
                onQuickPickBest={handleAutoPickSeats}
                className="h-[360px] w-full sm:h-[460px]"
              />
            </div>
          </section>
        </div>

        {/* Sticky Reservation Panel */}
        <aside className="min-w-0 w-full lg:col-span-5">
          <div className="card-editorial sticky top-24 p-5 sm:p-8 min-w-0">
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

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl bg-stone-50 p-3 text-center tabular-nums">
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

            {event.bookingClosesAt && !bookingClosed && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs dark:border-moss-700 dark:bg-moss-900">
                <span className="font-medium text-stone-600 dark:text-stone-300">
                  Sales close {new Date(event.bookingClosesAt).toLocaleString()}
                </span>
                <CountdownTimer expiresAt={event.bookingClosesAt} />
              </div>
            )}

            {bookingClosed && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-status-error/30 bg-status-error/10 px-3.5 py-3 text-xs font-semibold text-status-error">
                <Lock size={15} />
                <span>Bookings are closed for this event. No further seats can be held.</span>
              </div>
            )}

            {selectedSeats.length > 0 && (
              <div className="mt-4 rounded-xl border border-cyan-400/40 bg-cyan-500/10 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-moss dark:text-cyan-200">
                  <span>Selected 3D Seats ({selectedSeats.length})</span>
                  <button
                    type="button"
                    onClick={() => setSelectedSeats([])}
                    className="text-[11px] text-coral hover:underline"
                  >
                    Clear
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedSeats.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleToggleSeat(s)}
                      className="inline-flex items-center gap-1 rounded-full bg-cyan-400 px-2.5 py-0.5 font-mono text-[11px] font-bold text-moss-950 hover:bg-cyan-300"
                    >
                      {s}
                      <X size={11} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(selectedSeats.length > 0 || (isValidQty && Number(event.pricePerSeat ?? 0) > 0)) &&
              Number(event.pricePerSeat ?? 0) > 0 && (
                <div className="mt-4 flex items-center justify-between rounded-xl border border-coral-200 bg-coral-50 px-4 py-2.5 text-xs dark:border-coral/30 dark:bg-coral/15">
                  <span className="font-medium text-moss dark:text-stone-100">
                    Estimated Total ({effectiveSeatCount} seat{effectiveSeatCount > 1 ? 's' : ''})
                  </span>
                  <span className="font-bold text-coral-700 dark:text-coral-300 tabular-nums">
                    {formatSeatPrice(
                      effectiveSeatCount * Number(event.pricePerSeat ?? 0),
                      event.currency
                    )}
                  </span>
                </div>
              )}

            <form onSubmit={handleHoldSubmit} noValidate className="mt-6 space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="seat-quantity"
                    className="block text-xs font-semibold uppercase tracking-wider text-moss dark:text-stone-200"
                  >
                    Select Seat Quantity (or click 3D seats)
                  </label>
                  {!bookingClosed && availableSeats > 0 && allInteractiveLabels.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAutoPickSeats}
                      className="text-[11px] font-semibold text-coral hover:underline"
                    >
                      Auto-pick in 3D
                    </button>
                  )}
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease seat quantity"
                    disabled={bookingClosed || availableSeats <= 0 || Number(seatInput) <= 1}
                    onClick={() => {
                      const curr = Number.isInteger(Number(seatInput)) ? Number(seatInput) : 1;
                      handleQuantityChange(String(Math.max(1, curr - 1)));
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
                    onChange={(e) => handleQuantityChange(e.target.value)}
                    disabled={bookingClosed || availableSeats <= 0}
                    className="input-editorial text-center text-base font-semibold tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label="Increase seat quantity"
                    disabled={
                      bookingClosed || availableSeats <= 0 || Number(seatInput) >= availableSeats
                    }
                    onClick={() => {
                      const curr = Number.isInteger(Number(seatInput)) ? Number(seatInput) : 0;
                      handleQuantityChange(String(Math.min(availableSeats, curr + 1)));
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
                disabled={submitting || bookingClosed || availableSeats <= 0}
                className="btn-coral w-full py-3.5 text-sm"
              >
                {submitting
                  ? 'Locking Seats…'
                  : bookingClosed
                    ? 'Bookings Closed'
                    : availableSeats <= 0
                      ? 'Sold Out'
                      : user
                        ? selectedSeats.length > 0
                          ? `Lock ${selectedSeats.length} Seat(s) (${selectedSeats.slice(0, 3).join(', ')}${selectedSeats.length > 3 ? '…' : ''})`
                          : 'Place 2-Minute Hold'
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

