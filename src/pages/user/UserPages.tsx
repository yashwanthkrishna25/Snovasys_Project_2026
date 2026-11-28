import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { doc, onSnapshot } from 'firebase/firestore';
import { motion } from 'framer-motion';
import { Building2, CreditCard, QrCode, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { DashboardShell, type SidebarItem } from '@/components/dashboard/DashboardShell';
import { EventCard, formatSeatPrice } from '@/components/events/EventCard';
import { SeaturaIcon } from '@/components/icons/SeaturaIcon';
import { EventArenaScene } from '@/components/three/EventArenaScene';
import { SolarisDashboardVisual } from '@/components/three/SolarisDashboardVisual';
import { QrCodeBox } from '@/components/ui/QrCodeBox';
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
  getMyPaymentsApi,
  markNotificationReadApi,
  subscribeMyBookings,
  subscribeMyHolds,
  subscribeMyNotifications,
} from '@/services/booking/bookingService';
import { subscribePublishedEvents } from '@/services/events/eventService';
import { firestoreDb } from '@/services/firebase/config';
import type {
  Booking,
  NotificationItem,
  PaymentMethod,
  PaymentRecord,
  SeatHold,
  SeaturaEvent,
} from '@/types/domain';
import { compressImageFileToDataUrl } from '@/utils/imageUpload';
import { getCombinedSavedIds } from '@/utils/savedEventsSession';

const USER_NAV: SidebarItem[] = [
  { to: '/dashboard', label: 'Overview', icon: 'dashboard', end: true },
  { to: '/events', label: '3D Seat Explorer', icon: 'calendar' },
  { to: '/my-holds', label: 'Active Holds', icon: 'clock' },
  { to: '/my-bookings', label: 'My Bookings', icon: 'ticket' },
  { to: '/my-payments', label: 'Payments', icon: 'booking' },
  { to: '/saved', label: 'Saved Events', icon: 'heart' },
  { to: '/profile', label: 'Profile & Settings', icon: 'user' },
];

export const UserDashboardPage: React.FC = () => {
  const { user, profile } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [holds, setHolds] = useState<SeatHold[]>([]);
  const [events, setEvents] = useState<SeaturaEvent[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [inspectorEventId, setInspectorEventId] = useState<string>('');
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    getCombinedSavedIds(profile?.savedEventIds, user?.uid)
  );

  useEffect(() => {
    const syncSaved = () => setSavedIds(getCombinedSavedIds(profile?.savedEventIds, user?.uid));
    syncSaved();
    window.addEventListener('seatura-saved-change', syncSaved);
    return () => window.removeEventListener('seatura-saved-change', syncSaved);
  }, [profile?.savedEventIds, user?.uid]);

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
  const totalSpent = confirmedBookings.reduce((sum, b) => sum + Number(b.totalAmount ?? 0), 0);
  const totalSeatsOwned = confirmedBookings.reduce((sum, b) => sum + Number(b.seatCount ?? 0), 0);
  const preferredCity = profile?.preferences?.defaultCity?.trim().toLowerCase();
  const recommended = preferredCity
    ? [
        ...events.filter((e) => e.city.toLowerCase().includes(preferredCity)),
        ...events.filter((e) => !e.city.toLowerCase().includes(preferredCity)),
      ]
    : events;

  const savedEventsList = useMemo(
    () => events.filter((e) => savedIds.includes(e.eventId)),
    [events, savedIds]
  );

  const inspectorEvent = useMemo(() => {
    if (inspectorEventId) {
      const m = events.find((e) => e.eventId === inspectorEventId);
      if (m) return m;
    }
    const bookedId = confirmedBookings[0]?.eventId || activeHolds[0]?.eventId;
    if (bookedId) {
      const bMatch = events.find((e) => e.eventId === bookedId);
      if (bMatch) return bMatch;
    }
    return recommended[0] ?? events[0] ?? null;
  }, [events, inspectorEventId, confirmedBookings, activeHolds, recommended]);

  const userHighlightedSeats = useMemo(() => {
    if (!inspectorEvent) return [];
    const bookedSeats = confirmedBookings
      .filter((b) => b.eventId === inspectorEvent.eventId)
      .flatMap((b) => b.seatLabels ?? []);
    const heldSeats = activeHolds
      .filter((h) => h.eventId === inspectorEvent.eventId)
      .flatMap((h) => h.selectedSeats ?? []);
    return Array.from(new Set([...bookedSeats, ...heldSeats]));
  }, [inspectorEvent, confirmedBookings, activeHolds]);

  const navItems: SidebarItem[] = USER_NAV.map((item) =>
    item.to === '/my-holds'
      ? { ...item, badge: activeHolds.length }
      : item.to === '/saved'
        ? { ...item, badge: savedIds.length }
        : item
  );

  const firstName =
    profile?.displayName?.trim().split(' ')[0] ||
    user?.displayName?.trim().split(' ')[0] ||
    user?.email?.split('@')[0] ||
    'Member';

  return (
    <DashboardShell
      title={`Welcome back, ${firstName}`}
      subtitle="Live overview of your 3D seat holds, QR/Card confirmations, saved favorites, and personalized seat picks."
      workspaceBadge="Attendee Hub"
      items={navItems}
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50/80 px-4 py-3 dark:border-moss-800 dark:bg-moss-900/70">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-coral/15 px-3 py-1 font-semibold text-coral">
            <Sparkles size={12} /> Preferred City: {profile?.preferences?.defaultCity || 'All Cities'}
          </span>
          <span className="text-stone-500 dark:text-stone-400">
            {recommended.length} live event(s) available for instant 3D Hall inspection
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/events" className="btn-coral py-1.5 px-3.5 text-xs">
            Explore 3D Halls
          </Link>
          <Link to="/my-holds" className="btn-secondary py-1.5 px-3.5 text-xs">
            Active Holds ({activeHolds.length})
          </Link>
          <Link to="/my-bookings" className="btn-secondary py-1.5 px-3.5 text-xs">
            My QR Passes ({confirmedBookings.length})
          </Link>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Active 120s Holds',
            val: activeHolds.length,
            sub: activeHolds.length > 0 ? 'Complete checkout before expiry' : 'No pending checkout locks',
            cls: 'text-coral',
          },
          {
            label: 'Confirmed Tickets',
            val: confirmedBookings.length,
            sub: `${totalSeatsOwned} guaranteed seat(s)`,
            cls: 'text-status-success',
          },
          {
            label: 'Total Spent',
            val: formatSeatPrice(totalSpent, 'INR'),
            sub: '100% refundable before closing',
            cls: 'text-moss',
          },
          {
            label: 'Saved Favorites',
            val: savedIds.length,
            sub: 'Synced across browser sessions',
            cls: 'text-coral',
          },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.05 }}
            className="card-editorial p-4 sm:p-5"
          >
            <p className="text-xs font-medium text-stone-600">{kpi.label}</p>
            <p className={`mt-2 font-serif text-2xl sm:text-3xl font-semibold tabular-nums ${kpi.cls}`}>
              {kpi.val}
            </p>
            <p className="mt-1 text-[11px] text-stone-500 truncate">{kpi.sub}</p>
          </motion.div>
        ))}
      </div>

      {/* Live 3D Auditorium Hall & First-Person Seat View (Attendee Login) */}
      {inspectorEvent && (
        <section className="mt-6 grid gap-5 lg:grid-cols-12">
          <div className="card-editorial min-w-0 w-full flex flex-col justify-between p-4 sm:p-6 lg:col-span-5">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-coral">
                Interactive Hall Explorer
              </span>
              <h2 className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-moss">
                3D Auditorium Hall &amp; Seat POV
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                Preview your exact first-person view from any seat, inspect the full 3D Hall, or
                switch to 2D Theater Map to lock seats atomically for 120s.
              </p>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {recommended.slice(0, 4).map((ev) => (
                  <button
                    key={ev.eventId}
                    type="button"
                    onClick={() => setInspectorEventId(ev.eventId)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      inspectorEvent.eventId === ev.eventId
                        ? 'bg-coral text-white shadow-sm'
                        : 'border border-stone-200 bg-stone-50 text-moss hover:border-coral dark:border-moss-700 dark:bg-moss-900 dark:text-stone-200'
                    }`}
                  >
                    {ev.city} &bull; {ev.title.split(' ').slice(0, 2).join(' ')}
                  </button>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-stone-200 bg-stone-50 p-3 text-center text-xs tabular-nums dark:border-moss-800 dark:bg-moss-950/70">
                <div>
                  <p className="text-[10px] text-stone-500">Open</p>
                  <p className="font-mono text-base font-bold text-status-success">
                    {Math.max(
                      0,
                      inspectorEvent.capacity -
                        (inspectorEvent.activeHeldSeats ?? 0) -
                        (inspectorEvent.confirmedSeats ?? 0)
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-stone-500">Locked</p>
                  <p className="font-mono text-base font-bold text-status-warning">
                    {inspectorEvent.activeHeldSeats}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-stone-500">Booked</p>
                  <p className="font-mono text-base font-bold text-coral">
                    {inspectorEvent.confirmedSeats}
                  </p>
                </div>
              </div>

              {userHighlightedSeats.length > 0 && (
                <p className="mt-3 text-xs text-stone-600 dark:text-stone-300">
                  Your seats:{' '}
                  <span className="font-mono font-bold text-coral">
                    {userHighlightedSeats.join(', ')}
                  </span>
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                to={`/events/${inspectorEvent.eventId}`}
                className="btn-coral py-2 px-4 text-xs"
              >
                Select Seats &amp; Book &rarr;
              </Link>
              <Link to="/events" className="btn-secondary py-2 px-3.5 text-xs">
                All Events
              </Link>
            </div>
          </div>

          <div className="card-editorial min-w-0 w-full overflow-hidden p-3 sm:p-4 lg:col-span-7">
            <EventArenaScene
              mode="detail"
              eventTitle={inspectorEvent.title}
              capacity={inspectorEvent.capacity}
              availableSeats={Math.max(
                0,
                inspectorEvent.capacity -
                  (inspectorEvent.activeHeldSeats ?? 0) -
                  (inspectorEvent.confirmedSeats ?? 0)
              )}
              activeHeldSeats={inspectorEvent.activeHeldSeats}
              confirmedSeats={inspectorEvent.confirmedSeats}
              heldSeatIds={inspectorEvent.heldSeatIds ?? []}
              confirmedSeatIds={inspectorEvent.confirmedSeatIds ?? []}
              selectedSeats={userHighlightedSeats}
              interactive={false}
              defaultView="3d"
              className="h-[340px] w-full sm:h-[380px]"
            />
          </div>
        </section>
      )}

      {/* Solaris-Style Animated 3D Attendee Telemetry Hub */}
      <div className="mt-6">
        <SolarisDashboardVisual
          role="attendee"
          greeting={`Welcome, ${firstName}`}
          headlineStatLabel="Total Confirmed Spend"
          headlineStatValue={formatSeatPrice(totalSpent, 'INR')}
          headlineSubtext={`${confirmedBookings.length} active QR pass(es) & ${activeHolds.length} pending hold(s)`}
          accentCardTitle="Confirmed Value"
          accentCardValue={formatSeatPrice(totalSpent, 'INR')}
          accentCardSubtitle={`${totalSeatsOwned} reserved seat(s) backed by instant cancellation refund`}
          gaugeLabel="Reservation Completion"
          gaugePercent={
            bookings.length + activeHolds.length > 0
              ? Math.round(
                  (confirmedBookings.length /
                    Math.max(1, confirmedBookings.length + activeHolds.length)) *
                    100
                )
              : 100
          }
          gaugeDetailA={`${confirmedBookings.length} Pass(es)`}
          gaugeDetailB={`${savedIds.length} Saved Event(s)`}
          callouts={[
            { label: 'Active Holds', value: `${activeHolds.length} lock(s)`, accent: 'amber' },
            { label: 'Confirmed', value: `${confirmedBookings.length} ticket(s)`, accent: 'emerald' },
            { label: 'Owned Seats', value: `${totalSeatsOwned} seat(s)`, accent: 'cyan' },
            { label: 'Favorites', value: `${savedIds.length} saved`, accent: 'coral' },
          ]}
          pillars={[
            { label: 'Holds', value: activeHolds.length, maxValue: 5, color: '#F59E0B' },
            {
              label: 'Passes',
              value: confirmedBookings.length,
              maxValue: Math.max(4, confirmedBookings.length),
              color: '#10B981',
            },
            {
              label: 'Seats',
              value: totalSeatsOwned,
              maxValue: Math.max(6, totalSeatsOwned),
              color: '#38BDF8',
            },
            {
              label: 'Saved',
              value: savedIds.length,
              maxValue: Math.max(5, savedIds.length),
              color: '#FF5C7A',
            },
            {
              label: 'Alerts',
              value: notifications.length,
              maxValue: Math.max(5, notifications.length),
              color: '#A78BFA',
            },
          ]}
          feedTitle="Pass & Alert Feed"
          feedItems={[
            ...activeHolds.slice(0, 2).map((h) => ({
              id: h.holdId,
              title: h.eventTitle || h.eventId,
              detail: `${h.seatCount} seat(s) held • checkout open`,
              status: 'warning' as const,
            })),
            ...confirmedBookings.slice(0, 3).map((b) => ({
              id: b.bookingId,
              title: b.bookingReference,
              detail: `${b.eventTitle || b.eventId} (${b.seatCount} seats)`,
              status: 'success' as const,
            })),
          ]}
          waveValues={[
            12,
            18,
            24,
            Math.max(20, confirmedBookings.length * 16),
            Math.max(28, totalSeatsOwned * 15),
            Math.max(35, Math.round(totalSpent / 100)),
          ]}
        />
      </div>

      {/* Saved Favorites Strip */}
      <div className="mt-6 card-editorial p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg sm:text-xl font-semibold text-moss">
              Saved Favorites ({savedEventsList.length})
            </h2>
            <p className="text-xs text-stone-500">
              Syncs instantaneously with your black-to-pink heart toggles across this session.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/events" className="btn-coral py-2 px-4 text-xs">
              Explore 2D &amp; 3D Seats
            </Link>
            <Link to="/saved" className="btn-secondary py-2 px-4 text-xs">
              Open All Saved
            </Link>
          </div>
        </div>

        {savedEventsList.length === 0 ? (
          <p className="mt-4 text-xs text-stone-600">
            Tap the black heart icon on any event card to turn it pink and save it here.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedEventsList.slice(0, 3).map((ev) => (
              <Link
                key={ev.eventId}
                to={`/events/${ev.eventId}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs hover:border-coral transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-moss truncate">{ev.title}</p>
                  <p className="text-[11px] text-stone-500">
                    {ev.city} &bull; {ev.eventDate}
                  </p>
                </div>
                <span className="shrink-0 font-mono font-bold text-coral tabular-nums">
                  {formatSeatPrice(ev.pricePerSeat, ev.currency)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {activeHolds.length > 0 && (
        <section className="mt-8">
          <h2 className="font-serif text-xl font-semibold text-moss">Active Holds Requiring Payment</h2>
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
                    {hold.seatCount} seat(s) &bull; Total:{' '}
                    {formatSeatPrice(hold.totalAmount, hold.currency)} &bull; {hold.eventVenue}
                  </p>
                  {hold.selectedSeats && hold.selectedSeats.length > 0 && (
                    <p className="mt-1.5 font-mono text-[11px] font-semibold text-cyan-400">
                      3D Locked Seats: {hold.selectedSeats.join(', ')}
                    </p>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link to={`/checkout/${hold.holdId}`} className="btn-coral py-2 px-4 text-xs">
                    Proceed to QR / Card Pay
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

      <section className="mt-10">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-moss">
            {preferredCity
              ? `Recommended in ${profile?.preferences?.defaultCity} & Live Events`
              : 'Upcoming Live Events'}
          </h2>
          <Link to="/events" className="text-xs font-medium text-coral hover:underline">
            Explore all
          </Link>
        </div>
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {recommended.slice(0, 3).map((ev) => (
            <EventCard key={ev.eventId} event={ev} />
          ))}
        </div>
      </section>
    </DashboardShell>
  );
};

export const MyHoldsPage: React.FC = () => {
  const { user } = useAuth();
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
      subtitle="Temporary seat holds automatically release after 120 seconds if not confirmed."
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
                    {hold.seatCount} seat(s)
                    {hold.selectedSeats && hold.selectedSeats.length > 0
                      ? ` (${hold.selectedSeats.join(', ')})`
                      : ''}{' '}
                    &bull; {formatSeatPrice(hold.totalAmount, hold.currency)} &bull; {hold.eventDate}{' '}
                    &bull; {hold.eventVenue}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {hold.status === 'active' && (
                    <CountdownTimer expiresAt={hold.expiresAt} onExpired={refreshServerHolds} />
                  )}
                  {isActive && (
                    <>
                      <Link to={`/checkout/${hold.holdId}`} className="btn-coral py-2 px-4 text-xs">
                        Checkout &amp; Pay
                      </Link>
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

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi_qr');
  const [upiId, setUpiId] = useState('guest@upi');
  const [cardNumber, setCardNumber] = useState('4532 8810 2201 4242');
  const [cardExpiry, setCardExpiry] = useState('08/29');
  const [cardCvv, setCardCvv] = useState('842');
  const [bankChoice, setBankChoice] = useState('HDFC Bank');

  const handleExpiryRefresh = useCallback(() => {
    getMyHoldsApi().catch(() => undefined);
  }, []);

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

  if (loading) return <SeaturaLoader label="Loading hold & checkout session…" className="py-24" />;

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
  const totalAmount = Number(hold.totalAmount ?? Number(hold.pricePerSeat ?? 0) * hold.seatCount);
  const currency = hold.currency || 'INR';
  const isFree = totalAmount <= 0;
  const upiUri = `upi://pay?pa=seatura@upi&pn=SEATURA&am=${totalAmount}&cu=${currency}&tr=${hold.holdId}&tn=${encodeURIComponent(
    hold.eventTitle || 'SEATURA Seats'
  )}`;

  const handleConfirm = async () => {
    setError(null);
    if (!isFree && paymentMethod === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12 || cardCvv.trim().length < 3 || !cardExpiry.trim()) {
        setError('Please enter valid demo card details.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const last4 =
        paymentMethod === 'card' ? cardNumber.replace(/\D/g, '').slice(-4) || '4242' : null;
      const { booking } = await confirmHoldApi(hold.holdId, {
        paymentMethod: isFree ? 'free' : paymentMethod,
        cardLast4: last4,
        upiId: paymentMethod === 'upi_qr' ? upiId.trim() || 'qr-scan@upi' : bankChoice,
      });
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
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Summary */}
        <div className="card-editorial p-6 sm:p-7 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-stone-200 pb-4">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-coral">
              Hold Summary
            </span>
            <CountdownTimer expiresAt={hold.expiresAt} onExpired={handleExpiryRefresh} />
          </div>

          <h1 className="mt-4 font-serif text-2xl font-semibold text-moss">{hold.eventTitle}</h1>
          <p className="mt-1 text-xs text-stone-600">
            {hold.eventDate} &bull; {hold.eventVenue}
          </p>

          <div className="mt-6 space-y-3 border-t border-stone-200 pt-4 text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-stone-600">Held Seats</span>
              <span className="font-semibold text-moss">
                {hold.seatCount}
                {hold.selectedSeats && hold.selectedSeats.length > 0
                  ? ` (${hold.selectedSeats.join(', ')})`
                  : ''}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600">Price per Seat</span>
              <span className="text-moss">{formatSeatPrice(hold.pricePerSeat, currency)}</span>
            </div>
            <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-bold">
              <span>Total Payable</span>
              <span className="text-coral">{formatSeatPrice(totalAmount, currency)}</span>
            </div>
          </div>

          <div className="mt-6 flex items-start gap-2 rounded-2xl bg-stone-50 p-3.5 text-[11px] text-stone-600">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-status-success" />
            <span>
              Protected by deterministic client-persisted idempotency keys. Retrying on network drop
              never charges or books twice.
            </span>
          </div>
        </div>

        {/* Right: Temporary Payment & QR Code */}
        <div className="card-editorial p-6 sm:p-8 lg:col-span-7">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-coral">
            SEATURA Temporary Checkout
          </span>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-moss">
            {isFree ? 'Free Pass Confirmation' : 'Choose Payment Method'}
          </h2>
          <p className="mt-1 text-xs text-stone-600">
            Simulated payment capture for challenge evaluation — payments record atomically with
            your booking.
          </p>

          {!isFree && (
            <>
              <div className="mt-5 grid grid-cols-3 gap-2.5">
                {[
                  { id: 'upi_qr' as const, label: 'UPI / QR Code', icon: QrCode },
                  { id: 'card' as const, label: 'Card', icon: CreditCard },
                  { id: 'netbanking' as const, label: 'NetBanking', icon: Building2 },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPaymentMethod(opt.id)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 text-xs font-semibold transition-all ${
                      paymentMethod === opt.id
                        ? 'border-coral bg-coral-50 text-coral-700 shadow-sm dark:border-coral dark:bg-coral/20 dark:text-coral-200'
                        : 'border-stone-200 bg-white text-moss hover:border-moss dark:border-moss-700 dark:bg-moss-900 dark:text-stone-200 dark:hover:border-coral'
                    }`}
                  >
                    <opt.icon size={18} />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>

              {paymentMethod === 'upi_qr' && (
                <div className="mt-6 flex flex-col items-center rounded-2xl border border-stone-200 bg-stone-50 p-5 text-center sm:flex-row sm:text-left sm:gap-6">
                  <QrCodeBox value={upiUri} size={156} label="Scan with any UPI app" />
                  <div className="mt-4 flex-1 space-y-3 sm:mt-0">
                    <p className="text-xs font-semibold text-moss">
                      Instant UPI QR &bull; {formatSeatPrice(totalAmount, currency)}
                    </p>
                    <p className="text-[11px] text-stone-600">
                      Scan the generated QR code above or enter your UPI ID below, then click{' '}
                      <strong>Pay &amp; Confirm Seats</strong>.
                    </p>
                    <div>
                      <label className="block text-[11px] font-medium text-moss">
                        UPI ID (optional)
                      </label>
                      <input
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        className="input-editorial mt-1 py-2 text-xs"
                        placeholder="yourname@okaxis"
                      />
                    </div>
                  </div>
                </div>
              )}

              {paymentMethod === 'card' && (
                <div className="mt-6 space-y-3.5 rounded-2xl border border-stone-200 bg-stone-50 p-5">
                  <div>
                    <label className="block text-xs font-medium text-moss">Card Number (Demo)</label>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      className="input-editorial mt-1 font-mono tabular-nums"
                      placeholder="4532 8810 2201 4242"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-moss">Expiry (MM/YY)</label>
                      <input
                        type="text"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        className="input-editorial mt-1 font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-moss">CVV</label>
                      <input
                        type="password"
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        className="input-editorial mt-1 font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}

              {paymentMethod === 'netbanking' && (
                <div className="mt-6 space-y-3 rounded-2xl border border-stone-200 bg-stone-50 p-5">
                  <label className="block text-xs font-medium text-moss">
                    Select Bank / Wallet
                  </label>
                  <select
                    value={bankChoice}
                    onChange={(e) => setBankChoice(e.target.value)}
                    className="input-editorial"
                  >
                    <option>HDFC Bank</option>
                    <option>ICICI Bank</option>
                    <option>State Bank of India</option>
                    <option>Axis Bank</option>
                    <option>PhonePe Wallet</option>
                    <option>Amazon Pay</option>
                  </select>
                </div>
              )}
            </>
          )}

          {error && (
            <div className="mt-5">
              <ErrorBanner message={error} />
            </div>
          )}

          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting || expired}
              onClick={handleConfirm}
              className="btn-coral flex-1 py-3.5"
            >
              {submitting
                ? 'Capturing & Confirming…'
                : expired
                  ? 'Hold Expired'
                  : isFree
                    ? 'Confirm Free Booking'
                    : `Pay ${formatSeatPrice(totalAmount, currency)} & Confirm`}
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
        </div>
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
      subtitle="Confirmed e-tickets, payment receipts, and cancelled reservations."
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
          description="Browse upcoming experiences and confirm a hold to receive your e-ticket pass."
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
                  <span className="rounded-lg bg-stone-100 px-2.5 py-1 font-mono text-xs font-semibold text-moss dark:bg-moss-800 dark:text-stone-100">
                    {b.bookingReference}
                  </span>
                  <StatusBadge status={b.status} />
                  {b.paymentStatus && <StatusBadge status={b.paymentStatus} />}
                </div>
                <h3 className="mt-2 font-serif text-xl font-semibold text-moss">
                  {b.eventTitle || b.eventId}
                </h3>
                <p className="mt-1 text-xs text-stone-600 tabular-nums">
                  {b.seatCount} seat(s)
                  {b.seatLabels && b.seatLabels.length > 0
                    ? ` (${b.seatLabels.join(', ')})`
                    : ''}{' '}
                  &bull; {formatSeatPrice(b.totalAmount, b.currency)} &bull; {b.eventDate}{' '}
                  {b.eventStartTime} &bull; {b.eventVenue}, {b.eventCity}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link to={`/booking/${b.bookingId}`} className="btn-secondary py-2 px-4 text-xs">
                  View Ticket QR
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

export const MyPaymentsPage: React.FC = () => {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMyPaymentsApi()
      .then(setPayments)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Unable to load payment receipts.')
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardShell
      title="My Payment Receipts"
      subtitle="Verified transaction records across UPI QR, Card, and NetBanking checkouts."
      items={USER_NAV}
    >
      {error && <ErrorBanner message={error} />}
      {loading ? (
        <SeaturaLoader />
      ) : payments.length === 0 ? (
        <EmptyState
          icon="booking"
          title="No payment receipts yet"
          description="Confirm a seat hold during checkout to view transaction receipts here."
        />
      ) : (
        <div className="card-editorial overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Transaction Ref</th>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 tabular-nums">
              {payments.map((p) => (
                <tr key={p.paymentId}>
                  <td className="px-4 py-3 font-mono font-semibold">{p.transactionRef}</td>
                  <td className="px-4 py-3 font-mono">
                    <Link to={`/booking/${p.bookingId}`} className="text-coral hover:underline">
                      {p.bookingReference}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{p.eventTitle}</td>
                  <td className="px-4 py-3 uppercase">{p.method.replace('_', ' ')}</td>
                  <td className="px-4 py-3 font-semibold">
                    {formatSeatPrice(p.amount, p.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3">{new Date(p.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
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

  if (loading) return <SeaturaLoader label="Loading booking e-ticket…" className="py-24" />;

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

  const qrPayload = JSON.stringify({
    ref: booking.bookingReference,
    bookingId: booking.bookingId,
    eventId: booking.eventId,
    seats: booking.seatCount,
    status: booking.status,
  });

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <div className="card-editorial overflow-hidden">
        <div className="bg-moss-950 p-7 text-white">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs tracking-widest text-coral-300">
              {booking.bookingReference}
            </span>
            <StatusBadge status={booking.status} className="bg-white/95 dark:bg-moss-950/90" />
          </div>
          <h1 className="mt-3 font-serif text-3xl font-semibold">{booking.eventTitle}</h1>
          <p className="mt-1 text-xs text-stone-300">
            {booking.eventDate} &bull; {booking.eventStartTime} &bull; {booking.eventVenue},{' '}
            {booking.eventCity}
          </p>
        </div>

        <div className="grid gap-6 p-7 sm:grid-cols-12">
          <div className="flex justify-center sm:col-span-5">
            <QrCodeBox value={qrPayload} size={170} label="Gate Entry QR Pass" />
          </div>

          <div className="space-y-3 text-sm sm:col-span-7">
            <div className="flex justify-between">
              <span className="text-stone-600">Reserved Seats</span>
              <span className="font-semibold text-moss tabular-nums">
                {booking.seatCount}
                {booking.seatLabels && booking.seatLabels.length > 0
                  ? ` (${booking.seatLabels.join(', ')})`
                  : ''}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600">Total Paid</span>
              <span className="font-semibold text-moss tabular-nums">
                {formatSeatPrice(booking.totalAmount, booking.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600">Payment Method</span>
              <span className="uppercase text-xs font-semibold text-moss">
                {(booking.paymentMethod || 'confirmed').replace('_', ' ')} (
                {booking.paymentStatus || 'paid'})
              </span>
            </div>
            {booking.transactionRef && (
              <div className="flex justify-between">
                <span className="text-stone-600">Transaction Ref</span>
                <span className="font-mono text-xs text-moss">{booking.transactionRef}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-stone-600">Confirmed At</span>
              <span className="text-xs text-moss">
                {new Date(booking.confirmedAt).toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {error && (
          <div className="px-7 pb-4">
            <ErrorBanner message={error} />
          </div>
        )}

        <div className="flex flex-wrap gap-3 border-t border-stone-200 px-7 py-5 dark:border-moss-800">
          <Link to="/my-bookings" className="btn-secondary">
            All Bookings
          </Link>
          <Link to="/my-payments" className="btn-secondary">
            Payment Receipts
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-primary py-2.5 px-4 text-xs"
          >
            Print / Save E-Ticket
          </button>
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
              {cancelling ? 'Cancelling…' : 'Cancel Booking & Refund'}
            </button>
          )}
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
  const [emailNotifications, setEmailNotifications] = useState(
    profile?.preferences?.emailNotifications ?? true
  );
  const [holdReminders, setHoldReminders] = useState(
    profile?.preferences?.holdReminders ?? true
  );

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<{
    displayName: string;
    photoURL?: string;
    phone?: string;
    defaultCity?: string;
    organizationBio?: string;
  }>({
    resolver: zodResolver(profileSchema),
    values: {
      displayName: profile?.displayName || '',
      photoURL: profile?.photoURL || '',
      phone: profile?.preferences?.phone || '',
      defaultCity: profile?.preferences?.defaultCity || '',
      organizationBio: profile?.preferences?.organizationBio || '',
    },
  });

  const avatarPreview = watch('photoURL');

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 320, 0.8);
      setValue('photoURL', dataUrl, { shouldDirty: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to upload avatar.');
    }
  };

  const onSubmit = async (data: {
    displayName: string;
    photoURL?: string;
    phone?: string;
    defaultCity?: string;
    organizationBio?: string;
  }) => {
    setError(null);
    setSaved(false);
    try {
      await updateUserProfileApi({
        displayName: data.displayName,
        photoURL: data.photoURL,
        preferences: {
          phone: data.phone || '',
          defaultCity: data.defaultCity || '',
          organizationBio: data.organizationBio || '',
          emailNotifications,
          holdReminders,
        },
      });
      await refreshProfile();
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  return (
    <DashboardShell
      title="Profile & Personal Settings"
      subtitle="Manage your identity, city preferences, and notification alerts."
      items={USER_NAV}
    >
      <div className="max-w-2xl space-y-6">
        <div className="card-editorial p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt="Avatar"
                  className="h-14 w-14 rounded-2xl object-cover border border-stone-200"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-moss text-white font-serif text-xl">
                  {(profile?.displayName || 'S').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Account Role
                </p>
                <p className="mt-0.5 font-serif text-xl font-semibold capitalize text-moss">
                  {role}
                </p>
              </div>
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
              <SeaturaIcon name="success" size={16} /> Profile &amp; preferences updated.
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-moss">Display Name</label>
              <input type="text" {...register('displayName')} className="input-editorial mt-1.5" />
              {errors.displayName && (
                <p className="mt-1 text-xs text-status-error">{errors.displayName.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-moss">Phone Number</label>
              <input
                type="tel"
                {...register('phone')}
                placeholder="+91 98765 43210"
                className="input-editorial mt-1.5"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-moss">
                Preferred City (for event recommendations)
              </label>
              <input
                type="text"
                {...register('defaultCity')}
                placeholder="Hyderabad"
                className="input-editorial mt-1.5"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-moss">Upload Avatar Photo</label>
              <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-2.5 text-xs font-medium text-moss hover:border-coral dark:border-moss-700 dark:bg-moss-900 dark:text-stone-100">
                <Upload size={14} className="text-coral" />
                <span>Choose Image</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-moss">Avatar URL (optional)</label>
            <input
              type="text"
              {...register('photoURL')}
              placeholder="https://..."
              className="input-editorial mt-1.5"
            />
          </div>

          <div className="space-y-2.5 border-t border-stone-200 pt-4 text-xs">
            <label className="flex cursor-pointer items-center gap-2.5 text-moss">
              <input
                type="checkbox"
                checked={emailNotifications}
                onChange={(e) => setEmailNotifications(e.target.checked)}
                className="h-4 w-4 accent-coral"
              />
              Receive booking confirmation &amp; cancellation alerts
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-moss">
              <input
                type="checkbox"
                checked={holdReminders}
                onChange={(e) => setHoldReminders(e.target.checked)}
                className="h-4 w-4 accent-coral"
              />
              Show 120-second hold expiration warnings
            </label>
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-coral">
            {isSubmitting ? 'Saving…' : 'Save Profile & Settings'}
          </button>
        </form>
      </div>
    </DashboardShell>
  );
};

export const SavedEventsPage: React.FC = () => {
  const { user, profile } = useAuth();
  const [events, setEvents] = useState<SeaturaEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    getCombinedSavedIds(profile?.savedEventIds, user?.uid)
  );

  useEffect(() => {
    const syncSaved = () => setSavedIds(getCombinedSavedIds(profile?.savedEventIds, user?.uid));
    syncSaved();
    window.addEventListener('seatura-saved-change', syncSaved);
    return () => window.removeEventListener('seatura-saved-change', syncSaved);
  }, [profile?.savedEventIds, user?.uid]);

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

  const savedSet = new Set(savedIds);
  const savedEvents = events.filter((e) => savedSet.has(e.eventId));

  return (
    <DashboardShell
      title="Saved Events"
      subtitle="Your bookmarked concerts, summits, and workshops saved for this session & account."
      workspaceBadge="Attendee Hub"
      items={USER_NAV}
    >
      {loading ? (
        <SeaturaLoader />
      ) : savedEvents.length === 0 ? (
        <EmptyState
          icon="heart"
          title="No saved events yet"
          description="Tap the heart icon on any event card to bookmark it here for quick booking."
          action={
            <Link to="/events" className="btn-coral">
              Explore Events
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {savedEvents.map((ev) => (
            <EventCard key={ev.eventId} event={ev} />
          ))}
        </div>
      )}
    </DashboardShell>
  );
};
