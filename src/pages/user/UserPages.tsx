import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { doc, onSnapshot } from 'firebase/firestore';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { DashboardShell, type SidebarItem } from '@/components/dashboard/DashboardShell';
import { EventCard } from '@/components/events/EventCard';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import {
  CountdownTimer,
  EmptyState,
  ErrorBanner,
  StatusBadge,
} from '@/components/ui/UIPrimitives';
import { useAuth } from '@/contexts/AuthContext';
import { profileSchema } from '@/schemas/validation';
import { resendVerificationEmail, updateUserProfileApi } from '@/services/auth/authService';
import {
  cancelBookingApi,
  cancelHoldApi,
  confirmHoldApi,
  getMyHoldsApi,
  markNotificationReadApi,
  subscribeMyBookings,
  subscribeMyHolds,
  subscribeMyNotifications,
} from '@/services/booking/bookingService';
import { subscribePublishedEvents } from '@/services/events/eventService';
import { firestoreDb } from '@/services/firebase/config';
import type { Booking, NotificationItem, SeatHold, SeaturaEvent } from '@/types/domain';

const USER_NAV: SidebarItem[] = [
  { to: '/dashboard', label: 'Overview', icon: 'dashboard', end: true },
  { to: '/my-holds', label: 'Active Holds', icon: 'clock' },
  { to: '/my-bookings', label: 'My Bookings', icon: 'ticket' },
  { to: '/profile', label: 'Profile', icon: 'user' },
];

export const UserDashboardPage: React.FC = () => {
  const { user, profile } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [holds, setHolds] = useState<SeatHold[]>([]);
  const [events, setEvents] = useState<SeaturaEvent[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!user) return;
    getMyHoldsApi().catch(() => undefined);
    const u1 = subscribeMyBookings(user.uid, setBookings);
    const u2 = subscribeMyHolds(user.uid, setHolds);
    const u3 = subscribePublishedEvents(setEvents);
    const u4 = subscribeMyNotifications(user.uid, setNotifications);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [user]);

  const activeHolds = holds.filter((h) => h.status === 'active' && h.expiresAt > Date.now());
  const confirmedBookings = bookings.filter((b) => b.status === 'confirmed');

  return (
    <DashboardShell
      title={`Welcome back, ${profile?.displayName?.split(' ')[0] || 'Guest'}`}
      subtitle="Track your active 120-second holds, confirmed tickets, and notifications."
      items={USER_NAV}
    >
      {/* KPI summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card-editorial p-5">
          <p className="text-xs font-medium text-stone-600">Active Holds</p>
          <p className="mt-2 font-serif text-3xl font-semibold text-coral tabular-nums">
            {activeHolds.length}
          </p>
        </div>
        <div className="card-editorial p-5">
          <p className="text-xs font-medium text-stone-600">Confirmed Bookings</p>
          <p className="mt-2 font-serif text-3xl font-semibold text-status-success tabular-nums">
            {confirmedBookings.length}
          </p>
        </div>
        <div className="card-editorial p-5">
          <p className="text-xs font-medium text-stone-600">Unread Notifications</p>
          <p className="mt-2 font-serif text-3xl font-semibold text-moss tabular-nums">
            {notifications.filter((n) => !n.read).length}
          </p>
        </div>
      </div>

      {/* Active holds alert */}
      {activeHolds.length > 0 && (
        <section className="mt-8">
          <h2 className="font-serif text-xl font-semibold text-moss">Active Holds Requiring Action</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {activeHolds.map((hold) => (
              <div key={hold.holdId} className="card-editorial flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-serif text-lg font-semibold text-moss">
                      {hold.eventTitle || hold.eventId}
                    </h3>
                    <CountdownTimer expiresAt={hold.expiresAt} />
                  </div>
                  <p className="mt-2 text-xs text-stone-600 tabular-nums">
                    {hold.seatCount} seat(s) held &bull; {hold.eventVenue}
                  </p>
                </div>
                <div className="mt-4 flex gap-3">
                  <Link to={`/checkout/${hold.holdId}`} className="btn-coral py-2 px-4 text-xs">
                    Confirm Hold
                  </Link>
                  <Link to="/my-holds" className="btn-secondary py-2 px-4 text-xs">
                    Manage
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Notifications */}
      <section className="mt-8">
        <h2 className="font-serif text-xl font-semibold text-moss">Recent Notifications</h2>
        <div className="mt-4 space-y-2.5">
          {notifications.length === 0 ? (
            <p className="text-xs text-stone-600">No notifications yet.</p>
          ) : (
            notifications.slice(0, 5).map((n) => (
              <div
                key={n.notificationId}
                className="card-editorial flex items-center justify-between gap-4 p-4"
              >
                <div>
                  <p className="text-sm font-medium text-moss">{n.title}</p>
                  <p className="text-xs text-stone-600">{n.message}</p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markNotificationReadApi(n.notificationId)}
                    className="text-xs font-medium text-coral hover:underline shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Upcoming recommended events */}
      <section className="mt-10">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-moss">Upcoming Live Events</h2>
          <Link to="/events" className="text-xs font-medium text-coral hover:underline">
            Explore all
          </Link>
        </div>
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.slice(0, 3).map((ev) => (
            <EventCard key={ev.eventId} event={ev} />
          ))}
        </div>
      </section>
    </DashboardShell>
  );
};

export const MyHoldsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [holds, setHolds] = useState<SeatHold[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshServerHolds = useCallback(() => {
    getMyHoldsApi().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshServerHolds();
    return subscribeMyHolds(user.uid, setHolds, (err) => setError(err.message));
  }, [user, refreshServerHolds]);

  const handleConfirm = async (holdId: string) => {
    setError(null);
    setBusyId(holdId);
    try {
      const { booking } = await confirmHoldApi(holdId);
      navigate(`/booking/${booking.bookingId}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to confirm hold.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (holdId: string) => {
    setError(null);
    setBusyId(holdId);
    try {
      await cancelHoldApi(holdId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to cancel hold.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardShell
      title="Active & Past Holds"
      subtitle="Temporary reservations expire automatically after 120 seconds."
      items={USER_NAV}
    >
      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      )}

      {holds.length === 0 ? (
        <EmptyState
          icon="clock"
          title="No seat holds"
          description="Select seats on any published event to start a 2-minute hold."
          action={
            <Link to="/events" className="btn-coral">
              Discover Events
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {holds.map((hold) => {
            const isActive = hold.status === 'active' && hold.expiresAt > Date.now();
            return (
              <div
                key={hold.holdId}
                className="card-editorial flex flex-wrap items-center justify-between gap-4 p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="font-serif text-lg font-semibold text-moss">
                      {hold.eventTitle || hold.eventId}
                    </h3>
                    <StatusBadge status={hold.status} />
                  </div>
                  <p className="mt-1.5 text-xs text-stone-600 tabular-nums">
                    {hold.seatCount} seat(s) &bull; {hold.eventDate} &bull; {hold.eventVenue}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {hold.status === 'active' && (
                    <CountdownTimer expiresAt={hold.expiresAt} onExpired={refreshServerHolds} />
                  )}
                  {isActive && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === hold.holdId}
                        onClick={() => handleConfirm(hold.holdId)}
                        className="btn-coral py-2 px-4 text-xs"
                      >
                        {busyId === hold.holdId ? 'Confirming…' : 'Confirm Hold'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === hold.holdId}
                        onClick={() => handleCancel(hold.holdId)}
                        className="btn-secondary py-2 px-4 text-xs"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
};

export const CheckoutHoldPage: React.FC = () => {
  const { holdId } = useParams<{ holdId: string }>();
  const navigate = useNavigate();
  const [hold, setHold] = useState<SeatHold | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firestoreDb || !holdId) {
      setLoading(false);
      return;
    }
    return onSnapshot(
      doc(firestoreDb, 'holds', holdId),
      (snap) => {
        setHold(snap.exists() ? (snap.data() as SeatHold) : null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
  }, [holdId]);

  if (loading) return <SeaturaLoader label="Loading hold details…" className="py-24" />;

  if (!hold) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <ErrorBanner message="Hold not found or inaccessible." />
        <Link to="/events" className="btn-secondary mt-5">
          Return to Events
        </Link>
      </div>
    );
  }

  const expired = hold.status !== 'active' || hold.expiresAt <= Date.now();

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const { booking } = await confirmHoldApi(hold.holdId);
      navigate(`/booking/${booking.bookingId}`, { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Confirmation failed. You can safely retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await cancelHoldApi(hold.holdId);
      navigate(`/events/${hold.eventId}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to cancel hold.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <div className="card-editorial p-7 sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-5">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-coral">
              Idempotent Confirmation
            </span>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-moss">
              Confirm Your Seats
            </h1>
          </div>
          <CountdownTimer
            expiresAt={hold.expiresAt}
            onExpired={() => getMyHoldsApi().catch(() => undefined)}
          />
        </div>

        <div className="mt-6 space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-stone-600">Event</span>
            <span className="font-semibold text-moss">{hold.eventTitle}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-600">Date &amp; Venue</span>
            <span className="text-moss">
              {hold.eventDate} &bull; {hold.eventVenue}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-600">Held Seats</span>
            <span className="font-semibold text-moss tabular-nums">{hold.seatCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-600">Hold Status</span>
            <StatusBadge status={hold.status} />
          </div>
        </div>

        {error && (
          <div className="mt-5">
            <ErrorBanner message={error} />
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={submitting || expired}
            onClick={handleConfirm}
            className="btn-coral flex-1 py-3.5"
          >
            {submitting ? 'Confirming…' : expired ? 'Hold Expired' : 'Confirm Reservation'}
          </button>
          {hold.status === 'active' && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleCancel}
              className="btn-secondary py-3.5 px-6"
            >
              Release Hold
            </button>
          )}
        </div>

        <p className="mt-4 text-[11px] text-stone-500">
          Protected by a deterministic client-persisted idempotency key so retries never duplicate
          your booking.
        </p>
      </div>
    </div>
  );
};

export const MyBookingsPage: React.FC = () => {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    return subscribeMyBookings(user.uid, setBookings, (err) => setError(err.message));
  }, [user]);

  const handleCancelBooking = async (bookingId: string) => {
    setError(null);
    setBusyId(bookingId);
    try {
      await cancelBookingApi(bookingId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to cancel booking.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardShell
      title="My Bookings"
      subtitle="Confirmed and cancelled seat reservations tied to your account."
      items={USER_NAV}
    >
      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      )}

      {bookings.length === 0 ? (
        <EmptyState
          icon="ticket"
          title="No bookings yet"
          description="Browse upcoming experiences and confirm a hold to receive your booking reference."
          action={
            <Link to="/events" className="btn-coral">
              Browse Events
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <div
              key={b.bookingId}
              className="card-editorial flex flex-wrap items-center justify-between gap-4 p-5"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-lg bg-stone-100 px-2.5 py-1 font-mono text-xs font-semibold text-moss">
                    {b.bookingReference}
                  </span>
                  <StatusBadge status={b.status} />
                </div>
                <h3 className="mt-2 font-serif text-xl font-semibold text-moss">
                  {b.eventTitle || b.eventId}
                </h3>
                <p className="mt-1 text-xs text-stone-600 tabular-nums">
                  {b.seatCount} seat(s) &bull; {b.eventDate} {b.eventStartTime} &bull; {b.eventVenue},{' '}
                  {b.eventCity}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link to={`/booking/${b.bookingId}`} className="btn-secondary py-2 px-4 text-xs">
                  View Details
                </Link>
                {b.status === 'confirmed' && (
                  <button
                    type="button"
                    disabled={busyId === b.bookingId}
                    onClick={() => handleCancelBooking(b.bookingId)}
                    className="rounded-full border border-status-error/30 bg-status-error/10 px-4 py-2 text-xs font-medium text-status-error hover:bg-status-error/20 disabled:opacity-50"
                  >
                    {busyId === b.bookingId ? 'Cancelling…' : 'Cancel Booking'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardShell>
  );
};

export const BookingDetailPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!firestoreDb || !bookingId) {
      setLoading(false);
      return;
    }
    return onSnapshot(
      doc(firestoreDb, 'bookings', bookingId),
      (snap) => {
        setBooking(snap.exists() ? (snap.data() as Booking) : null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
  }, [bookingId]);

  if (loading) return <SeaturaLoader label="Loading booking confirmation…" className="py-24" />;

  if (!booking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <ErrorBanner message={error || 'Booking not found or access denied.'} />
        <Link to="/my-bookings" className="btn-secondary mt-5">
          Back to My Bookings
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <div className="card-editorial overflow-hidden">
        <div className="bg-moss-950 p-7 text-white">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs tracking-widest text-coral-300">
              {booking.bookingReference}
            </span>
            <StatusBadge status={booking.status} className="bg-white" />
          </div>
          <h1 className="mt-3 font-serif text-3xl font-semibold">{booking.eventTitle}</h1>
          <p className="mt-1 text-xs text-stone-300">
            {booking.eventDate} &bull; {booking.eventStartTime} &bull; {booking.eventVenue},{' '}
            {booking.eventCity}
          </p>
        </div>

        <div className="space-y-4 p-7 text-sm">
          <div className="flex justify-between">
            <span className="text-stone-600">Reserved Seats</span>
            <span className="font-semibold text-moss tabular-nums">{booking.seatCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-600">Confirmed At</span>
            <span className="text-moss">{new Date(booking.confirmedAt).toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-600">Hold ID</span>
            <span className="font-mono text-xs text-stone-600">{booking.holdId}</span>
          </div>

          {error && <ErrorBanner message={error} />}

          <div className="flex flex-wrap gap-3 border-t border-stone-200 pt-5">
            <Link to="/my-bookings" className="btn-secondary">
              All Bookings
            </Link>
            {booking.status === 'confirmed' && (
              <button
                type="button"
                disabled={cancelling}
                onClick={async () => {
                  setCancelling(true);
                  try {
                    await cancelBookingApi(booking.bookingId);
                  } catch (err: unknown) {
                    setError(err instanceof Error ? err.message : 'Unable to cancel booking.');
                  } finally {
                    setCancelling(false);
                  }
                }}
                className="rounded-full border border-status-error/30 bg-status-error/10 px-5 py-2.5 text-xs font-medium text-status-error hover:bg-status-error/20"
              >
                {cancelling ? 'Cancelling…' : 'Cancel Booking'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ProfilePage: React.FC = () => {
  const { user, profile, role, refreshProfile } = useAuth();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifMsg, setVerifMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ displayName: string; photoURL?: string }>({
    resolver: zodResolver(profileSchema),
    values: {
      displayName: profile?.displayName || '',
      photoURL: profile?.photoURL || '',
    },
  });

  const onSubmit = async (data: { displayName: string; photoURL?: string }) => {
    setError(null);
    setSaved(false);
    try {
      await updateUserProfileApi(data);
      await refreshProfile();
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  return (
    <DashboardShell title="Profile & Security" subtitle="Manage your identity settings." items={USER_NAV}>
      <div className="max-w-xl space-y-6">
        <div className="card-editorial p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Account Role
              </p>
              <p className="mt-1 font-serif text-xl font-semibold capitalize text-moss">{role}</p>
            </div>
            <StatusBadge status={user?.emailVerified ? 'verified' : 'unverified'} />
          </div>

          {!user?.emailVerified && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-status-warning/10 p-3 text-xs text-moss">
              <span>Your email is not verified yet.</span>
              <button
                type="button"
                onClick={async () => {
                  await resendVerificationEmail();
                  setVerifMsg('Verification link sent to your email.');
                }}
                className="font-semibold text-coral hover:underline"
              >
                Resend verification
              </button>
            </div>
          )}
          {verifMsg && <p className="mt-2 text-xs text-status-success">{verifMsg}</p>}
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="card-editorial space-y-4 p-6">
          {error && <ErrorBanner message={error} />}
          {saved && (
            <div className="flex items-center gap-2 rounded-xl bg-status-success/10 p-3 text-xs text-status-success">
              <SeaturaIcon name="success" size={16} /> Profile updated successfully.
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-moss">Display Name</label>
            <input type="text" {...register('displayName')} className="input-editorial mt-1.5" />
            {errors.displayName && (
              <p className="mt-1 text-xs text-status-error">{errors.displayName.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-moss">Avatar URL (optional)</label>
            <input
              type="url"
              {...register('photoURL')}
              placeholder="https://..."
              className="input-editorial mt-1.5"
            />
            {errors.photoURL && (
              <p className="mt-1 text-xs text-status-error">{errors.photoURL.message}</p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-coral">
            {isSubmitting ? 'Saving…' : 'Save Changes'}
          </button>
        </form>
      </div>
    </DashboardShell>
  );
};

