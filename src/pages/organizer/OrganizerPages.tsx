import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Lock,
  QrCode,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { DashboardShell, type SidebarItem } from '@/components/dashboard/DashboardShell';
import { formatSeatPrice } from '@/components/events/EventCard';
import { EventArenaScene } from '@/components/three/EventArenaScene';
import { SolarisDashboardVisual } from '@/components/three/SolarisDashboardVisual';
import { EmptyState, ErrorBanner, StatusBadge } from '@/components/ui/UIPrimitives';
import { useAuth } from '@/contexts/AuthContext';
import { eventFormSchema } from '@/schemas/validation';
import { updateUserProfileApi } from '@/services/auth/authService';
import { getOrganizerDashboardApi, verifyTicketCheckInApi } from '@/services/booking/bookingService';
import {
  archiveEventApi,
  createEventApi,
  getEventDetailsApi,
  publishEventApi,
  updateEventApi,
} from '@/services/events/eventService';
import {
  EVENT_CATEGORIES,
  type EventCategory,
  type OrganizerDashboardData,
} from '@/types/domain';
import { exportRowsToCsv } from '@/utils/exportCsv';
import { compressImageFileToDataUrl } from '@/utils/imageUpload';
import { isEventBookingClosed } from '@/utils/seatLayout';

const ORGANIZER_NAV: SidebarItem[] = [
  { to: '/organizer/dashboard', label: 'Overview', icon: 'dashboard', end: true },
  { to: '/organizer/events', label: 'My Events', icon: 'calendar' },
  { to: '/organizer/events/create', label: 'Create Event', icon: 'ticket' },
  { to: '/organizer/bookings', label: 'Bookings', icon: 'booking' },
  { to: '/organizer/payments', label: 'Payments', icon: 'analytics' },
  { to: '/organizer/analytics', label: 'Analytics', icon: 'analytics' },
  { to: '/organizer/settings', label: 'Settings', icon: 'settings' },
];

export const OrganizerDashboardPage: React.FC = () => {
  const [data, setData] = useState<OrganizerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState<string>('');

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await getOrganizerDashboardApi();
      setData(res);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load organizer dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => load(true), 15000);
    return () => window.clearInterval(id);
  }, [autoRefresh, load]);

  const paymentTotals = (data?.payments || []).reduce(
    (acc, p) => {
      if (p.status !== 'paid') return acc;
      acc[p.method] = (acc[p.method] || 0) + Number(p.amount ?? 0);
      return acc;
    },
    {} as Record<string, number>
  );

  const inspectedOrgEvent =
    (data?.events || []).find((ev) => ev.eventId === selectedEventId) ??
    (data?.events || [])[0] ??
    null;

  return (
    <DashboardShell
      title="Organizer Studio"
      subtitle="Create limited-capacity events, set auto-close schedules, check in gate QR passes, and track live ticket revenue."
      workspaceBadge="Organizer Studio"
      items={ORGANIZER_NAV}
    >
      {loading ? (
        <SeaturaLoader label="Loading organizer telemetry…" />
      ) : error || !data ? (
        <ErrorBanner message={error || 'Unable to load organizer metrics.'} onRetry={() => load()} />
      ) : (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50/80 px-4 py-3 dark:border-moss-800 dark:bg-moss-900/70">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-600 dark:text-stone-300">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                  className="h-4 w-4 accent-coral"
                />
                Live Sync (15s)
              </label>
              <span className="hidden h-4 w-px bg-stone-300 dark:bg-moss-700 sm:inline-block" />
              <span className="text-xs text-stone-500 dark:text-stone-400">
                {data.metrics.publishedEvents} Published &bull; {data.metrics.activeHeldSeats} Live Hold(s)
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/organizer/bookings" className="btn-secondary py-2 px-3.5 text-xs">
                Gate Check-In
              </Link>
              <Link to="/organizer/analytics" className="btn-secondary py-2 px-3.5 text-xs">
                Analytics
              </Link>
              <button
                type="button"
                onClick={() => load()}
                className="btn-secondary py-2 px-3.5 text-xs"
              >
                <RefreshCw size={13} /> Refresh Now
              </button>
              <Link to="/organizer/events/create" className="btn-coral py-2 px-4 text-xs">
                + Create Event
              </Link>
            </div>
          </div>

          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Total Events', val: data.metrics.totalEvents },
              { label: 'Published Events', val: data.metrics.publishedEvents },
              { label: 'Total Capacity', val: data.metrics.totalCapacity },
              { label: 'Active Held Seats', val: data.metrics.activeHeldSeats },
              { label: 'Confirmed Seats', val: data.metrics.confirmedSeats },
              { label: 'Available Seats', val: data.metrics.availableSeats },
              { label: 'Gross Revenue', val: formatSeatPrice(data.metrics.grossRevenue, 'INR') },
              { label: 'Net Captured', val: formatSeatPrice(data.metrics.netRevenue, 'INR') },
            ].map((m, idx) => (
              <motion.div
                key={m.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                className="card-editorial p-4 sm:p-5"
              >
                <p className="text-xs font-medium text-stone-600">{m.label}</p>
                <p className="mt-2 font-serif text-2xl sm:text-3xl font-semibold text-moss tabular-nums">
                  {m.val}
                </p>
              </motion.div>
            ))}
          </div>

          {/* Live 3D Auditorium Hall Inspector for Organizer Events */}
          {inspectedOrgEvent && (
            <section className="grid gap-5 lg:grid-cols-12">
              <div className="card-editorial min-w-0 w-full flex flex-col justify-between p-4 sm:p-6 lg:col-span-5">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-coral">
                    Live Venue Inspector
                  </span>
                  <h2 className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-moss">
                    3D Auditorium Hall &amp; First-Person Seat View
                  </h2>
                  <p className="mt-1 text-xs text-stone-500">
                    Inspect live locked holds, booked seats, and sightlines across any of your
                    events in 3D Hall, Seat POV, or 2D Theater Map.
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {data.events.slice(0, 5).map((ev) => (
                      <button
                        key={ev.eventId}
                        type="button"
                        onClick={() => setSelectedEventId(ev.eventId)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                          inspectedOrgEvent.eventId === ev.eventId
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
                      <p className="text-[10px] text-stone-500">Available</p>
                      <p className="font-mono text-base font-bold text-status-success">
                        {Math.max(
                          0,
                          inspectedOrgEvent.capacity -
                            (inspectedOrgEvent.activeHeldSeats ?? 0) -
                            (inspectedOrgEvent.confirmedSeats ?? 0)
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-stone-500">120s Holds</p>
                      <p className="font-mono text-base font-bold text-status-warning">
                        {inspectedOrgEvent.activeHeldSeats}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-stone-500">Confirmed</p>
                      <p className="font-mono text-base font-bold text-coral">
                        {inspectedOrgEvent.confirmedSeats}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  <Link
                    to={`/events/${inspectedOrgEvent.eventId}`}
                    className="btn-coral py-2 px-4 text-xs"
                  >
                    Open Public 3D Page &rarr;
                  </Link>
                  <Link
                    to={`/organizer/events/${inspectedOrgEvent.eventId}/edit`}
                    className="btn-secondary py-2 px-3.5 text-xs"
                  >
                    Edit Capacity / Close
                  </Link>
                </div>
              </div>

              <div className="card-editorial min-w-0 w-full overflow-hidden p-3 sm:p-4 lg:col-span-7">
                <EventArenaScene
                  mode="detail"
                  eventTitle={inspectedOrgEvent.title}
                  capacity={inspectedOrgEvent.capacity}
                  availableSeats={Math.max(
                    0,
                    inspectedOrgEvent.capacity -
                      (inspectedOrgEvent.activeHeldSeats ?? 0) -
                      (inspectedOrgEvent.confirmedSeats ?? 0)
                  )}
                  activeHeldSeats={inspectedOrgEvent.activeHeldSeats}
                  confirmedSeats={inspectedOrgEvent.confirmedSeats}
                  heldSeatIds={inspectedOrgEvent.heldSeatIds ?? []}
                  confirmedSeatIds={inspectedOrgEvent.confirmedSeatIds ?? []}
                  interactive={false}
                  defaultView="3d"
                  className="h-[340px] w-full sm:h-[380px]"
                />
              </div>
            </section>
          )}

          {/* Solaris-Style 3D Organizer Telemetry Hub */}
          <SolarisDashboardVisual
            role="organizer"
            greeting="Organizer Performance Studio"
            headlineStatLabel="Net Revenue Captured"
            headlineStatValue={formatSeatPrice(data.metrics.netRevenue, 'INR')}
            headlineSubtext={`${data.metrics.publishedEvents} live published event(s) • ${data.metrics.availableSeats} open seats across ${data.metrics.totalCapacity} capacity`}
            accentCardTitle="Gross Event Sales"
            accentCardValue={formatSeatPrice(data.metrics.grossRevenue, 'INR')}
            accentCardSubtitle={`${data.metrics.confirmedSeats} confirmed seat(s) • ${formatSeatPrice(data.metrics.refundedAmount, 'INR')} refunded`}
            gaugeLabel="Venue Fill Rate"
            gaugePercent={
              data.metrics.totalCapacity > 0
                ? Math.round(
                    ((data.metrics.confirmedSeats + data.metrics.activeHeldSeats) /
                      data.metrics.totalCapacity) *
                      100
                  )
                : 0
            }
            gaugeDetailA={`${data.metrics.confirmedSeats} Booked`}
            gaugeDetailB={`${data.metrics.activeHeldSeats} Active 120s Hold(s)`}
            callouts={[
              { label: 'Published', value: `${data.metrics.publishedEvents} / ${data.metrics.totalEvents} live`, accent: 'emerald' },
              { label: 'Active Holds', value: `${data.metrics.activeHeldSeats} locked`, accent: 'amber' },
              { label: 'Confirmed', value: `${data.metrics.confirmedSeats} seats`, accent: 'coral' },
              { label: 'Available', value: `${data.metrics.availableSeats} open`, accent: 'cyan' },
            ]}
            pillars={
              data.events.length > 0
                ? data.events.slice(0, 5).map((ev, i) => ({
                    label: ev.city || ev.title,
                    value: ev.confirmedSeats + ev.activeHeldSeats,
                    maxValue: Math.max(8, Math.round(ev.capacity * 0.25)),
                    displayValue: `${ev.confirmedSeats + ev.activeHeldSeats}/${ev.capacity}`,
                    color: isEventBookingClosed(ev)
                      ? '#6B7280'
                      : i % 2 === 0
                        ? '#10B981'
                        : '#FF5C7A',
                  }))
                : [
                    { label: 'Capacity', value: data.metrics.totalCapacity, maxValue: 200, color: '#38BDF8' },
                    { label: 'Confirmed', value: data.metrics.confirmedSeats, maxValue: 200, color: '#10B981' },
                  ]
            }
            feedTitle="Recent Studio Feed"
            feedItems={[
              ...data.activeHolds.slice(0, 2).map((h) => ({
                id: h.holdId,
                title: h.eventTitle || h.eventId,
                detail: `${h.seatCount} seats locked • awaiting pay`,
                status: 'warning' as const,
              })),
              ...data.recentBookings.slice(0, 3).map((b) => ({
                id: b.bookingId,
                title: b.bookingReference,
                detail: `${b.eventTitle || b.eventId} • ${formatSeatPrice(b.totalAmount, b.currency)}`,
                status: b.status === 'confirmed' ? ('success' as const) : ('coral' as const),
              })),
            ]}
            waveValues={[14, 24, 19, 42, 36, Math.max(48, data.metrics.confirmedSeats * 12), Math.max(60, Math.round(data.metrics.netRevenue / 120))]}
          />

          {/* Live Charts & Watchlist */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="card-editorial p-5 sm:p-6 lg:col-span-7">
              <h2 className="font-serif text-lg sm:text-xl font-semibold text-moss">
                Live Seat Occupancy by Event
              </h2>
              <div className="mt-4 space-y-3.5">
                {data.events.length === 0 ? (
                  <p className="text-xs text-stone-500">Create an event to monitor occupancy.</p>
                ) : (
                  data.events.slice(0, 5).map((ev) => {
                    const used = ev.confirmedSeats + ev.activeHeldSeats;
                    const pct = ev.capacity > 0 ? Math.min(100, Math.round((used / ev.capacity) * 100)) : 0;
                    const closed = isEventBookingClosed(ev);
                    return (
                      <div key={ev.eventId}>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
                          <span className="text-moss truncate max-w-[65%]">{ev.title}</span>
                          <span className="tabular-nums text-stone-600">
                            {used}/{ev.capacity} ({pct}%) {closed ? '• Closed' : ''}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-moss-800">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${
                              closed ? 'bg-stone-500' : 'bg-coral'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="card-editorial p-5 sm:p-6 lg:col-span-5">
              <h2 className="font-serif text-lg sm:text-xl font-semibold text-moss">
                Revenue Channels &amp; Live Holds
              </h2>
              <div className="mt-4 space-y-2.5 text-xs">
                {[
                  { label: 'UPI / QR Code', key: 'upi_qr' },
                  { label: 'Card Checkout', key: 'card' },
                  { label: 'NetBanking', key: 'netbanking' },
                ].map((ch) => (
                  <div
                    key={ch.key}
                    className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5"
                  >
                    <span className="font-medium text-moss">{ch.label}</span>
                    <span className="font-mono font-bold text-coral tabular-nums">
                      {formatSeatPrice(paymentTotals[ch.key] || 0, 'INR')}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-4 border-t border-stone-200 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Active Checkout Holds ({data.activeHolds.length})
                </p>
                {data.activeHolds.length === 0 ? (
                  <p className="mt-1.5 text-xs text-stone-500">No active holds awaiting payment.</p>
                ) : (
                  <div className="mt-2 space-y-1.5 text-xs">
                    {data.activeHolds.slice(0, 3).map((h) => (
                      <div key={h.holdId} className="flex justify-between text-moss">
                        <span className="truncate pr-2">{h.eventTitle || h.eventId}</span>
                        <span className="shrink-0 font-mono text-status-warning tabular-nums">
                          {h.seatCount} seats
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-serif text-xl font-semibold text-moss">Recent Event Bookings</h2>
            <Link to="/organizer/bookings" className="text-xs font-medium text-coral hover:underline">
              Open Gate Check-In Scanner &rarr;
            </Link>
          </div>

          {data.recentBookings.length === 0 ? (
            <EmptyState
              icon="ticket"
              title="No bookings across your events yet"
              description="Once attendees confirm holds on your published events, reservations will appear here."
            />
          ) : (
            <div className="card-editorial overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Reference</th>
                    <th className="px-4 py-3 font-semibold">Event</th>
                    <th className="px-4 py-3 font-semibold">Seats</th>
                    <th className="px-4 py-3 font-semibold">Amount</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 tabular-nums">
                  {data.recentBookings.slice(0, 10).map((b) => (
                    <tr key={b.bookingId}>
                      <td className="px-4 py-3 font-mono font-semibold">{b.bookingReference}</td>
                      <td className="px-4 py-3">{b.eventTitle}</td>
                      <td className="px-4 py-3">{b.seatCount}</td>
                      <td className="px-4 py-3 font-semibold">
                        {formatSeatPrice(b.totalAmount, b.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={b.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
};

export const OrganizerEventsPage: React.FC = () => {
  const [data, setData] = useState<OrganizerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setData(await getOrganizerDashboardApi());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load events.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <DashboardShell
      title="Manage My Events"
      subtitle="Publish, edit capacity or pricing safely, or archive owned events."
      items={ORGANIZER_NAV}
    >
      <div className="mb-6 flex justify-end">
        <Link to="/organizer/events/create" className="btn-coral text-xs">
          + Create Event
        </Link>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <SeaturaLoader />
      ) : !data || data.events.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="No events created yet"
          description="Create your first limited-capacity event with photo upload and ticket pricing."
          action={
            <Link to="/organizer/events/create" className="btn-coral">
              Create Event
            </Link>
          }
        />
      ) : (
        <div className="card-editorial overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Title</th>
                <th className="px-4 py-3 font-semibold">City &amp; Date</th>
                <th className="px-4 py-3 font-semibold">Price</th>
                <th className="px-4 py-3 font-semibold">Capacity</th>
                <th className="px-4 py-3 font-semibold">Held / Confirmed</th>
                <th className="px-4 py-3 font-semibold">Available</th>
                <th className="px-4 py-3 font-semibold">Auto-Close / Status</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 tabular-nums">
              {data.events.map((ev) => {
                const autoClosed = isEventBookingClosed(ev);
                return (
                  <tr key={ev.eventId}>
                    <td className="px-4 py-3 font-medium text-moss">{ev.title}</td>
                    <td className="px-4 py-3">
                      {ev.city} &bull; {ev.eventDate}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {formatSeatPrice(ev.pricePerSeat, ev.currency)}
                    </td>
                    <td className="px-4 py-3">{ev.capacity}</td>
                    <td className="px-4 py-3">
                      {ev.activeHeldSeats} / {ev.confirmedSeats}
                    </td>
                    <td className="px-4 py-3 font-semibold text-coral">{ev.availableSeats}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        {ev.status === 'archived' ? (
                          <StatusBadge status="archived" />
                        ) : (
                          <button
                            type="button"
                            title="Click to toggle Published / Closed"
                            onClick={async () => {
                              try {
                                setError(null);
                                const isCurrentlyClosed = autoClosed || ev.status === 'closed';
                                const nextState = isCurrentlyClosed ? 'published' : 'closed';
                                await publishEventApi(
                                  ev.eventId,
                                  nextState === 'published',
                                  nextState
                                );
                                await load();
                              } catch (err: unknown) {
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to toggle event status.'
                                );
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold capitalize transition-all hover:scale-105 ${
                              autoClosed || ev.status === 'closed'
                                ? 'border-status-error/40 bg-status-error/15 text-status-error hover:bg-status-error hover:text-white'
                                : ev.status === 'published'
                                  ? 'border-status-success/40 bg-status-success/15 text-status-success hover:bg-status-error/15 hover:text-status-error hover:border-status-error/40'
                                  : 'border-stone-400/40 bg-stone-500/15 text-stone-300 hover:bg-status-success/15 hover:text-status-success'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                autoClosed || ev.status === 'closed'
                                  ? 'bg-status-error'
                                  : ev.status === 'published'
                                    ? 'bg-status-success'
                                    : 'bg-stone-400'
                              }`}
                            />
                            {autoClosed && ev.status === 'published' ? 'closed' : ev.status}
                          </button>
                        )}
                        {ev.bookingClosesAt && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-stone-500">
                            <Clock size={10} />
                            {new Date(ev.bookingClosesAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2.5">
                        <Link
                          to={`/events/${ev.eventId}`}
                          className="font-medium text-stone-600 hover:text-moss dark:text-stone-300"
                        >
                          View
                        </Link>
                        <Link
                          to={`/organizer/events/${ev.eventId}/edit`}
                          className="font-medium text-moss hover:text-coral dark:text-stone-100"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              setError(null);
                              await createEventApi({
                                title: `${ev.title} (Copy)`,
                                description: ev.description,
                                category: ev.category,
                                coverImage: ev.coverImage,
                                venue: ev.venue,
                                city: ev.city,
                                country: ev.country,
                                eventDate: ev.eventDate,
                                startTime: ev.startTime,
                                endTime: ev.endTime,
                                pricePerSeat: ev.pricePerSeat,
                                currency: (ev.currency as 'INR' | 'USD' | 'EUR') || 'INR',
                                highlights: ev.highlights,
                                capacity: ev.capacity,
                                bookingClosesAt: ev.bookingClosesAt ?? null,
                                status: 'draft',
                              });
                              await load();
                            } catch (err: unknown) {
                              setError(err instanceof Error ? err.message : 'Unable to clone event.');
                            }
                          }}
                          className="inline-flex items-center gap-1 font-medium text-stone-600 hover:text-coral dark:text-stone-300"
                        >
                          <Copy size={11} /> Clone
                        </button>
                        {ev.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                setError(null);
                                const nextState = ev.status === 'closed' ? 'published' : 'closed';
                                await publishEventApi(ev.eventId, nextState === 'published', nextState);
                                await load();
                              } catch (err: unknown) {
                                setError(
                                  err instanceof Error ? err.message : 'Unable to update close status.'
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1 font-medium text-status-warning hover:underline"
                          >
                            <Lock size={11} />
                            {ev.status === 'closed' ? 'Reopen' : 'Close Sales'}
                          </button>
                        )}
                        {ev.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                setError(null);
                                await publishEventApi(ev.eventId, ev.status !== 'published');
                                await load();
                              } catch (err: unknown) {
                                setError(
                                  err instanceof Error ? err.message : 'Unable to update status.'
                                );
                              }
                            }}
                            className="font-medium text-coral hover:underline"
                          >
                            {ev.status === 'published' ? 'Unpublish' : 'Publish'}
                          </button>
                        )}
                        {ev.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                setError(null);
                                await archiveEventApi(ev.eventId);
                                await load();
                              } catch (err: unknown) {
                                setError(
                                  err instanceof Error ? err.message : 'Unable to archive event.'
                                );
                              }
                            }}
                            className="font-medium text-stone-600 hover:text-status-error dark:text-stone-300"
                          >
                            Archive
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </DashboardShell>
  );
};

export const EventFormPage: React.FC<{
  mode: 'create' | 'edit';
  navOverride?: SidebarItem[];
  backPath?: string;
  workspaceBadge?: string;
}> = ({ mode, navOverride, backPath = '/organizer/events', workspaceBadge }) => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(mode === 'edit');
  const [serverError, setServerError] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  type FormValues = {
    title: string;
    description: string;
    category: string;
    coverImage: string;
    venue: string;
    city: string;
    country: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    pricePerSeat: number;
    currency: 'INR' | 'USD' | 'EUR';
    highlightsText?: string;
    capacity: number;
    bookingCloseDate?: string;
    bookingCloseTime?: string;
    status: 'draft' | 'published' | 'closed';
  };

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      category: 'Music',
      status: 'published',
      capacity: 100,
      pricePerSeat: 499,
      currency: 'INR',
      startTime: '19:00',
      endTime: '22:00',
      country: 'India',
      bookingCloseDate: '',
      bookingCloseTime: '23:59',
      coverImage:
        'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
    },
  });

  const coverPreview = watch('coverImage');
  const watchedTitle = watch('title');
  const watchedCity = watch('city');
  const watchedVenue = watch('venue');
  const watchedCap = Number(watch('capacity') || 100);
  const watchedPrice = Number(watch('pricePerSeat') || 0);
  const watchedCurrency = watch('currency') || 'INR';

  useEffect(() => {
    if (mode !== 'edit' || !eventId) return;
    getEventDetailsApi(eventId)
      .then((ev) => {
        let closeDateStr = '';
        let closeTimeStr = '23:59';
        if (ev.bookingClosesAt) {
          const d = new Date(ev.bookingClosesAt);
          closeDateStr = d.toISOString().slice(0, 10);
          closeTimeStr = d.toTimeString().slice(0, 5);
        }
        reset({
          title: ev.title,
          description: ev.description,
          category: ev.category,
          coverImage: ev.coverImage,
          venue: ev.venue,
          city: ev.city,
          country: ev.country,
          eventDate: ev.eventDate,
          startTime: ev.startTime,
          endTime: ev.endTime,
          pricePerSeat: ev.pricePerSeat ?? 499,
          currency: (ev.currency as 'INR' | 'USD' | 'EUR') || 'INR',
          highlightsText: (ev.highlights || []).join(', '),
          capacity: ev.capacity,
          bookingCloseDate: closeDateStr,
          bookingCloseTime: closeTimeStr,
          status:
            ev.status === 'draft'
              ? 'draft'
              : ev.status === 'closed'
                ? 'closed'
                : 'published',
        });
      })
      .catch((err) => setServerError(err instanceof Error ? err.message : 'Failed to load event.'))
      .finally(() => setLoading(false));
  }, [mode, eventId, reset]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setServerError(null);
    try {
      setUploadStatus('Optimizing cover image…');
      const dataUrl = await compressImageFileToDataUrl(file, 960, 0.8);
      setValue('coverImage', dataUrl, { shouldValidate: true });
      setUploadStatus(`Uploaded ${file.name} (ready to save).`);
    } catch (err: unknown) {
      setUploadStatus(null);
      setServerError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    const highlights = (values.highlightsText || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);

    let bookingClosesAt: number | null = null;
    if (values.bookingCloseDate) {
      const timeStr = values.bookingCloseTime || '23:59';
      const parsedTs = new Date(`${values.bookingCloseDate}T${timeStr}:00`).getTime();
      if (Number.isFinite(parsedTs)) {
        bookingClosesAt = parsedTs;
      }
    }

    try {
      if (mode === 'create') {
        await createEventApi({
          title: values.title,
          description: values.description,
          category: values.category as EventCategory,
          coverImage: values.coverImage,
          venue: values.venue,
          city: values.city,
          country: values.country,
          eventDate: values.eventDate,
          startTime: values.startTime,
          endTime: values.endTime,
          pricePerSeat: Number(values.pricePerSeat),
          currency: values.currency,
          highlights,
          capacity: Number(values.capacity),
          bookingClosesAt,
          status: values.status,
        });
      } else if (eventId) {
        await updateEventApi({
          eventId,
          title: values.title,
          description: values.description,
          category: values.category as EventCategory,
          coverImage: values.coverImage,
          venue: values.venue,
          city: values.city,
          country: values.country,
          eventDate: values.eventDate,
          startTime: values.startTime,
          endTime: values.endTime,
          pricePerSeat: Number(values.pricePerSeat),
          currency: values.currency,
          highlights,
          capacity: Number(values.capacity),
          bookingClosesAt,
          status: values.status,
        });
      }
      navigate(backPath);
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Unable to save event.');
    }
  };

  return (
    <DashboardShell
      title={mode === 'create' ? 'Create New Event' : 'Edit Event'}
      subtitle="Upload cover photography, configure seat capacity, auto-close date, pricing, and live 3D seating."
      workspaceBadge={workspaceBadge || 'Organizer Studio'}
      items={navOverride || ORGANIZER_NAV}
    >
      {loading ? (
        <SeaturaLoader />
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="card-editorial space-y-5 p-5 sm:p-8 xl:col-span-7"
          >
            {serverError && <ErrorBanner message={serverError} />}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-moss">Event Title</label>
                <input
                  {...register('title')}
                  className="input-editorial mt-1.5"
                  placeholder="Hyderabad Indie Symphony Night"
                />
                {errors.title && (
                  <p className="mt-1 text-xs text-status-error">{errors.title.message}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-moss">Description</label>
                <textarea
                  rows={4}
                  {...register('description')}
                  className="input-editorial mt-1.5"
                  placeholder="Describe the experience, lineup, acoustic design, and entry instructions…"
                />
                {errors.description && (
                  <p className="mt-1 text-xs text-status-error">{errors.description.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-moss">Category</label>
                <select {...register('category')} className="input-editorial mt-1.5">
                  {EVENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-moss">Fixed Seat Capacity</label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  {...register('capacity')}
                  className="input-editorial mt-1.5 tabular-nums"
                />
                {errors.capacity && (
                  <p className="mt-1 text-xs text-status-error">{errors.capacity.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-moss">
                  Ticket Price per Seat (0 = Free)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  {...register('pricePerSeat')}
                  className="input-editorial mt-1.5 tabular-nums"
                />
                {errors.pricePerSeat && (
                  <p className="mt-1 text-xs text-status-error">{errors.pricePerSeat.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-moss">Currency</label>
                <select {...register('currency')} className="input-editorial mt-1.5">
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-moss">Event Date</label>
                <input type="date" {...register('eventDate')} className="input-editorial mt-1.5" />
                {errors.eventDate && (
                  <p className="mt-1 text-xs text-status-error">{errors.eventDate.message}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-moss">Start Time</label>
                  <input type="time" {...register('startTime')} className="input-editorial mt-1.5" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-moss">End Time</label>
                  <input type="time" {...register('endTime')} className="input-editorial mt-1.5" />
                </div>
              </div>

              {/* Scheduled Booking Auto-Close */}
              <div className="sm:col-span-2 grid gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-moss">
                    Auto-Close Bookings Date (optional)
                  </label>
                  <input
                    type="date"
                    {...register('bookingCloseDate')}
                    className="input-editorial mt-1.5"
                  />
                  <p className="mt-1 text-[10px] text-stone-500">
                    Event automatically closes sales after this date/time.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-moss">Auto-Close Time</label>
                  <input
                    type="time"
                    {...register('bookingCloseTime')}
                    className="input-editorial mt-1.5"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-moss">Venue</label>
                <input
                  {...register('venue')}
                  className="input-editorial mt-1.5"
                  placeholder="Shilpakala Vedika"
                />
                {errors.venue && (
                  <p className="mt-1 text-xs text-status-error">{errors.venue.message}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-moss">City</label>
                  <input
                    {...register('city')}
                    className="input-editorial mt-1.5"
                    placeholder="Hyderabad"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-moss">Country</label>
                  <input
                    {...register('country')}
                    className="input-editorial mt-1.5"
                    placeholder="India"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-moss">
                  Event Highlights (comma-separated, optional)
                </label>
                <input
                  {...register('highlightsText')}
                  className="input-editorial mt-1.5"
                  placeholder="Dolby Atmos Acoustic Hall, Instant QR Gate Pass, Free Parking"
                />
              </div>

              {/* Cover Photo Upload + URL */}
              <div className="sm:col-span-2 space-y-3 rounded-2xl border border-stone-200 bg-stone-50 p-4 dark:border-moss-700 dark:bg-moss-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-moss dark:text-stone-100">
                    Event Cover Photo (Upload from Device or Paste URL)
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-moss px-3.5 py-1.5 text-xs font-medium text-white hover:bg-moss-800 dark:bg-stone-100 dark:text-moss-950">
                    <Upload size={13} />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <input
                  type="text"
                  {...register('coverImage')}
                  className="input-editorial"
                  placeholder="https://... or uploaded image"
                />
                {uploadStatus && <p className="text-[11px] text-status-success">{uploadStatus}</p>}
                {errors.coverImage && (
                  <p className="text-xs text-status-error">{errors.coverImage.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-moss">Publication Status</label>
                <select {...register('status')} className="input-editorial mt-1.5">
                  <option value="published">Published (Live for booking)</option>
                  <option value="draft">Draft (Hidden)</option>
                  <option value="closed">Closed (Sales Ended)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button type="submit" disabled={isSubmitting} className="btn-coral">
                {isSubmitting ? 'Saving…' : mode === 'create' ? 'Create Event' : 'Save Changes'}
              </button>
              <Link to={backPath} className="btn-secondary">
                Cancel
              </Link>
            </div>
          </form>

          {/* Live Venue & 3D Capacity Preview */}
          <aside className="space-y-5 xl:col-span-5">
            <div className="card-editorial overflow-hidden">
              {coverPreview && (
                <img
                  src={coverPreview}
                  alt="Cover preview"
                  className="h-44 w-full object-cover"
                />
              )}
              <div className="p-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-coral">
                  Live Card Preview
                </p>
                <h3 className="mt-1 font-serif text-xl font-semibold text-moss">
                  {watchedTitle || 'Untitled Event'}
                </h3>
                <p className="mt-1 text-xs text-stone-600">
                  {watchedVenue || 'Venue'}, {watchedCity || 'City'}
                </p>
                <div className="mt-3 flex items-center justify-between border-t border-stone-200 pt-3 text-xs font-semibold">
                  <span className="text-coral">
                    {formatSeatPrice(watchedPrice, watchedCurrency)} / seat
                  </span>
                  <span className="tabular-nums text-moss">{watchedCap} Seats Capacity</span>
                </div>
              </div>
            </div>

            <div className="card-editorial p-4">
              <p className="mb-3 text-xs font-semibold text-moss">
                3D Auditorium Seating Preview ({Math.min(Math.max(1, watchedCap), 140)} rendered seats)
              </p>
              <EventArenaScene
                mode="hero"
                capacity={Math.max(1, watchedCap)}
                availableSeats={Math.max(1, watchedCap)}
                activeHeldSeats={0}
                confirmedSeats={0}
                className="h-[280px] w-full"
              />
            </div>
          </aside>
        </div>
      )}
    </DashboardShell>
  );
};

export const OrganizerBookingsPage: React.FC = () => {
  const [data, setData] = useState<OrganizerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ticketRef, setTicketRef] = useState('');
  const [checkInMsg, setCheckInMsg] = useState<string | null>(null);
  const [checkInErr, setCheckInErr] = useState<string | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setData(await getOrganizerDashboardApi());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to fetch bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleVerifyCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketRef.trim()) return;
    setCheckInMsg(null);
    setCheckInErr(null);
    setCheckingIn(true);
    try {
      const res = await verifyTicketCheckInApi(ticketRef.trim());
      setCheckInMsg(
        res.alreadyCheckedIn
          ? `Already checked in: ${res.booking.bookingReference} (${res.booking.seatCount} seats for ${res.booking.eventTitle}).`
          : `Checked in ${res.booking.bookingReference} — ${res.booking.seatCount} seat(s) admitted for ${res.booking.eventTitle}!`
      );
      setTicketRef('');
      await load();
    } catch (err: unknown) {
      setCheckInErr(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <DashboardShell
      title="Bookings & Gate Ticket Check-In"
      subtitle="Verify attendee booking references at venue entry and export booking ledgers."
      items={ORGANIZER_NAV}
    >
      {/* Live Ticket Check-In Scanner */}
      <form onSubmit={handleVerifyCheckIn} className="card-editorial mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <QrCode size={20} className="text-coral" />
            <div>
              <h2 className="font-serif text-lg font-semibold text-moss dark:text-stone-100">
                Venue Gate Ticket Check-In
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Enter an attendee booking reference (e.g., SEA-HYD-DEMO01) to admit entry.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={ticketRef}
              onChange={(e) => setTicketRef(e.target.value)}
              placeholder="SEA-XXXX-XXXXXX"
              className="input-editorial w-56 font-mono text-xs uppercase"
            />
            <button type="submit" disabled={checkingIn} className="btn-coral py-2.5 px-5 text-xs">
              {checkingIn ? 'Verifying…' : 'Verify & Admit'}
            </button>
          </div>
        </div>
        {checkInMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-status-success/10 p-3 text-xs text-status-success">
            <CheckCircle2 size={15} /> {checkInMsg}
          </div>
        )}
        {checkInErr && (
          <div className="mt-3">
            <ErrorBanner message={checkInErr} />
          </div>
        )}
      </form>

      {loading ? (
        <SeaturaLoader />
      ) : error || !data ? (
        <ErrorBanner message={error || 'Unable to fetch bookings.'} onRetry={load} />
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  'seatura-organizer-bookings.csv',
                  data.recentBookings.map((b) => ({
                    bookingReference: b.bookingReference,
                    eventTitle: b.eventTitle,
                    seatCount: b.seatCount,
                    totalAmount: b.totalAmount ?? 0,
                    currency: b.currency ?? 'INR',
                    status: b.status,
                    checkedIn: b.checkedInAt ? 'Yes' : 'No',
                    confirmedAt: new Date(b.confirmedAt).toISOString(),
                  }))
                )
              }
              className="btn-secondary py-2 px-4 text-xs"
            >
              <Download size={14} /> Export Bookings CSV
            </button>
          </div>

          <div className="card-editorial overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-600 dark:border-moss-800 dark:bg-moss-900 dark:text-stone-300">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Seats</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Check-In</th>
                  <th className="px-4 py-3">Confirmed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-moss-800 tabular-nums">
                {data.recentBookings.map((b) => (
                  <tr key={b.bookingId}>
                    <td className="px-4 py-3 font-mono font-semibold">{b.bookingReference}</td>
                    <td className="px-4 py-3">{b.eventTitle}</td>
                    <td className="px-4 py-3">{b.seatCount}</td>
                    <td className="px-4 py-3 font-semibold">
                      {formatSeatPrice(b.totalAmount, b.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="px-4 py-3">
                      {b.checkedInAt ? (
                        <StatusBadge status="confirmed" />
                      ) : (
                        <span className="text-stone-500">Pending</span>
                      )}
                    </td>
                    <td className="px-4 py-3">{new Date(b.confirmedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardShell>
  );
};

export const OrganizerPaymentsPage: React.FC = () => {
  const [data, setData] = useState<OrganizerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setData(await getOrganizerDashboardApi());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to fetch payments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <DashboardShell
      title="Organizer Payment Ledger"
      subtitle="Track UPI QR, Card, and NetBanking payments and refunds across your events."
      items={ORGANIZER_NAV}
    >
      {loading ? (
        <SeaturaLoader />
      ) : error || !data ? (
        <ErrorBanner message={error || 'Unable to fetch payments.'} onRetry={load} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="card-editorial p-5">
              <p className="text-xs text-stone-600">Gross Revenue</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-moss tabular-nums">
                {formatSeatPrice(data.metrics.grossRevenue, 'INR')}
              </p>
            </div>
            <div className="card-editorial p-5">
              <p className="text-xs text-stone-600">Net Revenue</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-status-success tabular-nums">
                {formatSeatPrice(data.metrics.netRevenue, 'INR')}
              </p>
            </div>
            <div className="card-editorial p-5">
              <p className="text-xs text-stone-600">Refunded</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-status-error tabular-nums">
                {formatSeatPrice(data.metrics.refundedAmount, 'INR')}
              </p>
            </div>
          </div>

          {data.payments.length === 0 ? (
            <EmptyState
              icon="booking"
              title="No payments recorded yet"
              description="Payments appear automatically whenever attendees confirm holds on your events."
            />
          ) : (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToCsv(
                      'seatura-organizer-payments.csv',
                      data.payments.map((p) => ({
                        transactionRef: p.transactionRef,
                        bookingReference: p.bookingReference,
                        eventTitle: p.eventTitle,
                        userEmail: p.userEmail,
                        method: p.method,
                        amount: p.amount,
                        currency: p.currency,
                        status: p.status,
                        createdAt: new Date(p.createdAt).toISOString(),
                      }))
                    )
                  }
                  className="btn-secondary py-2 px-4 text-xs"
                >
                  <Download size={14} /> Export Payments CSV
                </button>
              </div>
              <div className="card-editorial overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                  <tr>
                    <th className="px-4 py-3">Transaction Ref</th>
                    <th className="px-4 py-3">Booking</th>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Buyer</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 tabular-nums">
                  {data.payments.map((p) => (
                    <tr key={p.paymentId}>
                      <td className="px-4 py-3 font-mono font-semibold">{p.transactionRef}</td>
                      <td className="px-4 py-3 font-mono">{p.bookingReference}</td>
                      <td className="px-4 py-3">{p.eventTitle}</td>
                      <td className="px-4 py-3">{p.userEmail || p.userId}</td>
                      <td className="px-4 py-3 uppercase">{p.method.replace('_', ' ')}</td>
                      <td className="px-4 py-3 font-semibold">
                        {formatSeatPrice(p.amount, p.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={p.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
};

export const OrganizerAnalyticsPage: React.FC = () => {
  const [data, setData] = useState<OrganizerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getOrganizerDashboardApi()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  const totalUsed = data ? data.metrics.confirmedSeats + data.metrics.activeHeldSeats : 0;
  const fillOverall =
    data && data.metrics.totalCapacity > 0
      ? Math.round((totalUsed / data.metrics.totalCapacity) * 100)
      : 0;
  const checkedInCount = (data?.recentBookings || []).filter((b) => Boolean(b.checkedInAt)).length;

  return (
    <DashboardShell
      title="Event Utilization Analytics"
      subtitle="Seat fill ratios, revenue capture, and check-in conversion across your hosted events."
      workspaceBadge="Organizer Studio"
      items={ORGANIZER_NAV}
    >
      {loading ? (
        <SeaturaLoader />
      ) : !data || data.events.length === 0 ? (
        <EmptyState
          icon="analytics"
          title="No analytics yet"
          description="Publish events to track real-time utilization."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            <div className="card-editorial p-5">
              <p className="text-xs text-stone-600">Overall Occupancy</p>
              <p className="mt-1 font-serif text-3xl font-semibold text-coral tabular-nums">
                {fillOverall}%
              </p>
            </div>
            <div className="card-editorial p-5">
              <p className="text-xs text-stone-600">Confirmed Revenue</p>
              <p className="mt-1 font-serif text-3xl font-semibold text-status-success tabular-nums">
                {formatSeatPrice(data.metrics.netRevenue, 'INR')}
              </p>
            </div>
            <div className="card-editorial p-5">
              <p className="text-xs text-stone-600">Confirmed Tickets</p>
              <p className="mt-1 font-serif text-3xl font-semibold text-moss tabular-nums">
                {data.recentBookings.length}
              </p>
            </div>
            <div className="card-editorial p-5">
              <p className="text-xs text-stone-600">Gate Check-Ins Admitted</p>
              <p className="mt-1 font-serif text-3xl font-semibold text-moss tabular-nums">
                {checkedInCount}
              </p>
            </div>
          </div>

          <div className="card-editorial space-y-5 p-6">
            <h2 className="font-serif text-xl font-semibold text-moss">
              Per-Event Capacity &amp; Sales Velocity
            </h2>
            {data.events.map((ev) => {
              const used = ev.confirmedSeats + ev.activeHeldSeats;
              const pct = ev.capacity > 0 ? Math.round((used / ev.capacity) * 100) : 0;
              const estRevenue = ev.confirmedSeats * Number(ev.pricePerSeat ?? 0);
              return (
                <div key={ev.eventId} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
                    <div className="flex items-center gap-2">
                      <span className="text-moss font-semibold">{ev.title}</span>
                      <StatusBadge
                        status={isEventBookingClosed(ev) && ev.status === 'published' ? 'closed' : ev.status}
                      />
                    </div>
                    <span className="text-stone-600 tabular-nums">
                      {used} / {ev.capacity} ({pct}%) &bull;{' '}
                      <strong className="text-coral">
                        {formatSeatPrice(estRevenue, ev.currency)}
                      </strong>
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-moss-800">
                    <div
                      className="h-full rounded-full bg-coral transition-all duration-700"
                      style={{ width: `${Math.max(pct, used > 0 ? 3 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </DashboardShell>
  );
};

export const OrganizerSettingsPage: React.FC = () => {
  const { profile, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [phone, setPhone] = useState(profile?.preferences?.phone || '');
  const [defaultCity, setDefaultCity] = useState(profile?.preferences?.defaultCity || '');
  const [organizationBio, setOrganizationBio] = useState(
    profile?.preferences?.organizationBio || ''
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await updateUserProfileApi({
        displayName: displayName.trim() || profile?.displayName || 'Organizer',
        preferences: {
          phone,
          defaultCity,
          organizationBio,
          emailNotifications: true,
        },
      });
      await refreshProfile();
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell
      title="Organizer Studio Settings"
      subtitle="Manage organizer identity, default city, and contact details."
      items={ORGANIZER_NAV}
    >
      <form onSubmit={handleSave} className="card-editorial max-w-xl space-y-4 p-6">
        <div>
          <label className="block text-xs font-medium text-moss">Organizer / Brand Name</label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="input-editorial mt-1.5"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-moss">Primary City</label>
            <input
              value={defaultCity}
              onChange={(e) => setDefaultCity(e.target.value)}
              placeholder="Hyderabad"
              className="input-editorial mt-1.5"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-moss">Support Phone</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="input-editorial mt-1.5"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-moss">Organization Bio</label>
          <textarea
            rows={3}
            value={organizationBio}
            onChange={(e) => setOrganizationBio(e.target.value)}
            className="input-editorial mt-1.5"
            placeholder="Describe your venue or production collective…"
          />
        </div>
        {saved && <p className="text-xs text-status-success">Organizer settings saved.</p>}
        <button type="submit" disabled={saving} className="btn-coral">
          {saving ? 'Saving…' : 'Save Settings'}
        </button>
      </form>
    </DashboardShell>
  );
};
