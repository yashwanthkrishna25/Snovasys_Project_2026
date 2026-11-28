import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, CheckCircle2, Download, Lock, Megaphone, QrCode, RefreshCw } from 'lucide-react';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { DashboardShell, type SidebarItem } from '@/components/dashboard/DashboardShell';
import { formatSeatPrice } from '@/components/events/EventCard';
import { EventArenaScene } from '@/components/three/EventArenaScene';
import { SolarisDashboardVisual } from '@/components/three/SolarisDashboardVisual';
import { EmptyState, ErrorBanner, StatusBadge } from '@/components/ui/UIPrimitives';
import { EventFormPage } from '@/pages/organizer/OrganizerPages';
import {
  assignOrganizerRoleApi,
  broadcastNotificationApi,
  cancelBookingApi,
  getAdminBookingsApi,
  getAdminDashboardApi,
  getAdminEventsApi,
  getAdminPaymentsApi,
  getAdminUsersApi,
  getAuditLogsApi,
  getSystemSettingsApi,
  reconcileAllEventsApi,
  reconcileEventInventoryApi,
  suspendUserApi,
  updateSystemSettingApi,
  verifyTicketCheckInApi,
} from '@/services/booking/bookingService';
import { archiveEventApi, publishEventApi } from '@/services/events/eventService';
import { collection, onSnapshot } from 'firebase/firestore';
import { firestoreDb } from '@/services/firebase/config';
import type {
  AdminDashboardData,
  AuditLog,
  Booking,
  InventoryReconciliationRow,
  PaymentRecord,
  SeatHold,
  SeaturaEvent,
  UserProfile,
} from '@/types/domain';
import { exportRowsToCsv } from '@/utils/exportCsv';
import { isEventBookingClosed } from '@/utils/seatLayout';

export const ADMIN_NAV: SidebarItem[] = [
  { to: '/admin/dashboard', label: 'Overview', icon: 'dashboard', end: true },
  { to: '/admin/live', label: 'Live Monitor', icon: 'analytics' },
  { to: '/admin/users', label: 'Users & Roles', icon: 'users' },
  { to: '/admin/events', label: 'All Events', icon: 'calendar' },
  { to: '/admin/events/create', label: 'Create Event', icon: 'ticket' },
  { to: '/admin/bookings', label: 'All Bookings', icon: 'booking' },
  { to: '/admin/payments', label: 'Payments', icon: 'analytics' },
  { to: '/admin/inventory', label: 'Inventory Audit', icon: 'analytics' },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: 'booking' },
  { to: '/admin/settings', label: 'Platform Settings', icon: 'settings' },
];

export const AdminDashboardPage: React.FC = () => {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bTitle, setBTitle] = useState('');
  const [bMsg, setBMsg] = useState('');
  const [bTarget, setBTarget] = useState<'all' | 'user' | 'organizer'>('all');
  const [bResult, setBResult] = useState<string | null>(null);
  const [bBusy, setBBusy] = useState(false);
  const [selectedAdminEventId, setSelectedAdminEventId] = useState<string>('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setData(await getAdminDashboardApi());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bTitle.trim() || !bMsg.trim()) return;
    setBBusy(true);
    setBResult(null);
    try {
      const res = await broadcastNotificationApi({
        title: bTitle.trim(),
        message: bMsg.trim(),
        type: 'info',
        targetRole: bTarget,
      });
      setBResult(`Broadcast sent to ${res.sentCount} user(s).`);
      setBTitle('');
      setBMsg('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Broadcast failed.');
    } finally {
      setBBusy(false);
    }
  };

  return (
    <DashboardShell
      title="Administration Control Center"
      subtitle="Full platform authority: users, organizers, events, payments, inventory reconciliation, and audit logs."
      darkSidebar
      items={ADMIN_NAV}
    >
      {loading ? (
        <SeaturaLoader label="Aggregating Firestore metrics…" />
      ) : error || !data ? (
        <ErrorBanner message={error || 'Failed to load dashboard.'} onRetry={load} />
      ) : (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50/80 px-4 py-3 dark:border-moss-800 dark:bg-moss-900/70">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-coral/15 px-3 py-1 text-xs font-semibold text-coral">
                <Activity size={13} /> Platform Command Telemetry
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  data.inventoryExceptions.length === 0
                    ? 'bg-status-success/15 text-status-success'
                    : 'bg-status-error/15 text-status-error'
                }`}
              >
                {data.inventoryExceptions.length === 0
                  ? 'G1–G5 Books Reconciled'
                  : `${data.inventoryExceptions.length} Inventory Alert(s)`}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/admin/users" className="btn-secondary py-2 px-3.5 text-xs">
                Users &amp; Roles
              </Link>
              <Link to="/admin/inventory" className="btn-secondary py-2 px-3.5 text-xs">
                Audit Books
              </Link>
              <button
                type="button"
                onClick={load}
                className="btn-secondary py-2 px-3.5 text-xs"
              >
                <RefreshCw size={13} /> Refresh
              </button>
              <Link to="/admin/events/create" className="btn-coral py-2 px-4 text-xs">
                + Create Event
              </Link>
              <Link to="/admin/live" className="btn-primary py-2 px-4 text-xs">
                Live Stream Monitor
              </Link>
            </div>
          </div>

          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Total Users', val: data.metrics.totalUsers },
              { label: 'Active Organizers', val: data.metrics.activeOrganizers },
              { label: 'Published Events', val: data.metrics.publishedEvents },
              { label: 'Total Capacity', val: data.metrics.totalCapacity },
              { label: 'Active Held Seats', val: data.metrics.activeHeldSeats },
              { label: 'Confirmed Seats', val: data.metrics.confirmedSeats },
              { label: 'Available Seats', val: data.metrics.availableSeats },
              { label: 'Gross Paid Volume', val: formatSeatPrice(data.metrics.totalRevenue, 'INR') },
            ].map((kpi, idx) => (
              <motion.div
                key={kpi.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                className="card-editorial p-4 sm:p-5"
              >
                <p className="text-xs font-medium text-stone-600">{kpi.label}</p>
                <p className="mt-2 font-serif text-2xl sm:text-3xl font-semibold text-moss tabular-nums">
                  {kpi.val}
                </p>
              </motion.div>
            ))}
          </div>

          {/* Platform Live 3D Auditorium Inspector */}
          {data.recentEvents.length > 0 && (() => {
            const inspectedAdminEvent =
              data.recentEvents.find((ev) => ev.eventId === selectedAdminEventId) ??
              data.recentEvents[0];
            return (
              <section className="grid gap-5 lg:grid-cols-12">
                <div className="card-editorial min-w-0 w-full flex flex-col justify-between p-4 sm:p-6 lg:col-span-5">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-coral">
                      Global Seat Telemetry
                    </span>
                    <h2 className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-moss">
                      3D Auditorium Hall &amp; First-Person Seat View
                    </h2>
                    <p className="mt-1 text-xs text-stone-500">
                      Preview your exact first-person view from any seat, audit live 120s holds vs
                      booked seats, or inspect the 2D Theater Map across any event.
                    </p>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {data.recentEvents.slice(0, 5).map((ev) => (
                        <button
                          key={ev.eventId}
                          type="button"
                          onClick={() => setSelectedAdminEventId(ev.eventId)}
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                            inspectedAdminEvent.eventId === ev.eventId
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
                            inspectedAdminEvent.capacity -
                              (inspectedAdminEvent.activeHeldSeats ?? 0) -
                              (inspectedAdminEvent.confirmedSeats ?? 0)
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-stone-500">Locked</p>
                        <p className="font-mono text-base font-bold text-status-warning">
                          {inspectedAdminEvent.activeHeldSeats}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-stone-500">Booked</p>
                        <p className="font-mono text-base font-bold text-coral">
                          {inspectedAdminEvent.confirmedSeats}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2">
                    <Link
                      to={`/events/${inspectedAdminEvent.eventId}`}
                      className="btn-coral py-2 px-4 text-xs"
                    >
                      Inspect Full Event &rarr;
                    </Link>
                    <Link to="/admin/inventory" className="btn-secondary py-2 px-3.5 text-xs">
                      Audit Books
                    </Link>
                  </div>
                </div>

                <div className="card-editorial min-w-0 w-full overflow-hidden p-3 sm:p-4 lg:col-span-7">
                  <EventArenaScene
                    mode="detail"
                    eventTitle={inspectedAdminEvent.title}
                    capacity={inspectedAdminEvent.capacity}
                    availableSeats={Math.max(
                      0,
                      inspectedAdminEvent.capacity -
                        (inspectedAdminEvent.activeHeldSeats ?? 0) -
                        (inspectedAdminEvent.confirmedSeats ?? 0)
                    )}
                    activeHeldSeats={inspectedAdminEvent.activeHeldSeats}
                    confirmedSeats={inspectedAdminEvent.confirmedSeats}
                    heldSeatIds={inspectedAdminEvent.heldSeatIds ?? []}
                    confirmedSeatIds={inspectedAdminEvent.confirmedSeatIds ?? []}
                    interactive={false}
                    defaultView="3d"
                    className="h-[340px] w-full sm:h-[380px]"
                  />
                </div>
              </section>
            );
          })()}

          {/* Solaris-Style 3D Platform Telemetry Hub */}
          <SolarisDashboardVisual
            role="admin"
            greeting="SEATURA Platform Command"
            headlineStatLabel="Total Seat Inventory"
            headlineStatValue={`${data.metrics.confirmedSeats}/${data.metrics.totalCapacity}`}
            headlineSubtext={`${data.metrics.publishedEvents} published event(s) • ${data.metrics.activeOrganizers} active organizers • ${data.metrics.expiredHoldsCount} expired holds released`}
            accentCardTitle="Platform Gross Volume"
            accentCardValue={formatSeatPrice(data.metrics.totalRevenue, 'INR')}
            accentCardSubtitle={`${data.metrics.paymentsCount} transactions processed (${formatSeatPrice(data.metrics.refundedRevenue, 'INR')} refunded)`}
            gaugeLabel="Reconciliation & Fill"
            gaugePercent={
              data.metrics.totalCapacity > 0
                ? Math.max(
                    100 - data.inventoryExceptions.length * 10,
                    Math.round(
                      ((data.metrics.confirmedSeats + data.metrics.activeHeldSeats) /
                        data.metrics.totalCapacity) *
                        100
                    )
                  )
                : 100
            }
            gaugeDetailA={`${data.inventoryExceptions.length === 0 ? '100% Balanced' : `${data.inventoryExceptions.length} Mismatch`}`}
            gaugeDetailB={`${data.metrics.availableSeats} Open Seats Platform-Wide`}
            callouts={[
              { label: 'Users', value: `${data.metrics.totalUsers} active`, accent: 'cyan' },
              { label: 'Organizers', value: `${data.metrics.activeOrganizers} studios`, accent: 'emerald' },
              { label: 'Active Holds', value: `${data.metrics.activeHeldSeats} locked`, accent: 'amber' },
              { label: 'Confirmed', value: `${data.metrics.confirmedSeats} booked`, accent: 'coral' },
            ]}
            pillars={
              data.recentEvents.length > 0
                ? data.recentEvents.slice(0, 5).map((ev, i) => ({
                    label: ev.city || ev.title,
                    value: ev.confirmedSeats + ev.activeHeldSeats,
                    maxValue: Math.max(10, Math.round(ev.capacity * 0.25)),
                    displayValue: `${ev.confirmedSeats + ev.activeHeldSeats}/${ev.capacity}`,
                    color: i % 2 === 0 ? '#10B981' : '#FF5C7A',
                  }))
                : [
                    { label: 'Users', value: data.metrics.totalUsers, maxValue: 20, color: '#38BDF8' },
                    { label: 'Events', value: data.metrics.totalEvents, maxValue: 20, color: '#10B981' },
                  ]
            }
            feedTitle="Live Ledger Feed"
            feedItems={data.recentBookings.slice(0, 4).map((b) => ({
              id: b.bookingId,
              title: b.bookingReference,
              detail: `${b.eventTitle || b.eventId} • ${formatSeatPrice(b.totalAmount, b.currency)}`,
              status: b.status === 'confirmed' ? 'success' : 'warning',
            }))}
            waveValues={[18, 28, 22, 46, 38, 66, 58, Math.max(75, data.metrics.confirmedSeats * 8)]}
          />

          {data.inventoryExceptions.length > 0 && (
            <ErrorBanner
              message={`${data.inventoryExceptions.length} event(s) reported an inventory reconciliation mismatch. Visit the Inventory page to inspect and repair.`}
            />
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card-editorial p-6">
              <h2 className="font-serif text-xl font-semibold text-moss">Category Distribution</h2>
              <div className="mt-5 space-y-3.5">
                {data.categoryDistribution.map((cat) => {
                  const maxCount = Math.max(1, ...data.categoryDistribution.map((c) => c.count));
                  const pct = Math.round((cat.count / maxCount) * 100);
                  return (
                    <div key={cat.category}>
                      <div className="flex justify-between text-xs font-medium">
                        <span>{cat.category}</span>
                        <span className="tabular-nums text-stone-600">
                          {cat.count} event(s) &bull; {cat.seatsBooked} seats booked
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full rounded-full bg-stone-200 dark:bg-moss-800">
                        <div className="h-full rounded-full bg-coral" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card-editorial p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-semibold text-moss">Recent Payments</h2>
                <Link to="/admin/payments" className="text-xs font-medium text-coral hover:underline">
                  View all
                </Link>
              </div>
              <div className="mt-4 divide-y divide-stone-200 text-xs">
                {data.recentPayments.length === 0 ? (
                  <p className="py-4 text-stone-500">No payment records yet.</p>
                ) : (
                  data.recentPayments.slice(0, 6).map((p) => (
                    <div key={p.paymentId} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-mono font-semibold text-moss">{p.transactionRef}</p>
                        <p className="text-stone-500">
                          {p.eventTitle} &bull; {p.method.toUpperCase()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-moss tabular-nums">
                          {formatSeatPrice(p.amount, p.currency)}
                        </p>
                        <StatusBadge status={p.status} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Broadcast Platform Notification */}
          <form onSubmit={handleBroadcast} className="card-editorial p-6">
            <div className="flex items-center gap-2 text-coral">
              <Megaphone size={18} />
              <h2 className="font-serif text-xl font-semibold text-moss dark:text-stone-100">
                Broadcast Platform Notification
              </h2>
            </div>
            <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">
              Deliver real-time alerts to all active attendees, organizers, or the entire platform.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <input
                type="text"
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                placeholder="Alert title…"
                className="input-editorial sm:col-span-1"
              />
              <input
                type="text"
                value={bMsg}
                onChange={(e) => setBMsg(e.target.value)}
                placeholder="Message to send…"
                className="input-editorial sm:col-span-2"
              />
              <div className="flex gap-2">
                <select
                  value={bTarget}
                  onChange={(e) => setBTarget(e.target.value as 'all' | 'user' | 'organizer')}
                  className="input-editorial"
                >
                  <option value="all">All</option>
                  <option value="user">Users</option>
                  <option value="organizer">Organizers</option>
                </select>
                <button type="submit" disabled={bBusy} className="btn-coral shrink-0 px-4 py-2 text-xs">
                  {bBusy ? 'Sending…' : 'Send'}
                </button>
              </div>
            </div>
            {bResult && <p className="mt-3 text-xs text-status-success">{bResult}</p>}
          </form>
        </div>
      )}
    </DashboardShell>
  );
};

export const AdminUsersPage: React.FC = () => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setUsers(await getAdminUsersApi());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = users.filter(
    (u) =>
      u.displayName.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <DashboardShell
      title="User & Role Management"
      subtitle="Assign organizer privileges or suspend accounts via trusted server custom claims."
      darkSidebar
      items={ADMIN_NAV}
    >
      <div className="mb-5 max-w-sm">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search users by name or email…"
          className="input-editorial"
        />
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <SeaturaLoader />
      ) : (
        <div className="card-editorial overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {filtered.map((u) => (
                <tr key={u.uid}>
                  <td className="px-4 py-3 font-medium text-moss">{u.displayName}</td>
                  <td className="px-4 py-3">{u.email}</td>
                  <td className="px-4 py-3 capitalize">{u.role}</td>
                  <td className="px-4 py-3">
                    {u.role === 'admin' ? (
                      <StatusBadge status={u.status} />
                    ) : (
                      <button
                        type="button"
                        title="Click to toggle Active / Suspended"
                        onClick={async () => {
                          try {
                            setError(null);
                            await suspendUserApi(u.uid, u.status !== 'suspended');
                            await load();
                          } catch (err: unknown) {
                            setError(
                              err instanceof Error ? err.message : 'Unable to toggle user status.'
                            );
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold capitalize transition-all hover:scale-105 ${
                          u.status === 'suspended'
                            ? 'border-status-error/40 bg-status-error/15 text-status-error hover:bg-status-success/15 hover:text-status-success'
                            : 'border-status-success/40 bg-status-success/15 text-status-success hover:bg-status-error/15 hover:text-status-error'
                        }`}
                      >
                        {u.status}
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {u.role !== 'admin' && (
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              setError(null);
                              await assignOrganizerRoleApi(
                                u.uid,
                                u.role === 'organizer' ? 'user' : 'organizer'
                              );
                              await load();
                            } catch (err: unknown) {
                              setError(
                                err instanceof Error ? err.message : 'Unable to update user role.'
                              );
                            }
                          }}
                          className="font-medium text-coral hover:underline"
                        >
                          {u.role === 'organizer' ? 'Revoke Organizer' : 'Make Organizer'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              setError(null);
                              await suspendUserApi(u.uid, u.status !== 'suspended');
                              await load();
                            } catch (err: unknown) {
                              setError(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to update user status.'
                              );
                            }
                          }}
                          className="font-medium text-stone-600 hover:text-status-error"
                        >
                          {u.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardShell>
  );
};

export const AdminEventsPage: React.FC = () => {
  const [events, setEvents] = useState<SeaturaEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setEvents(await getAdminEventsApi());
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
      title="All Platform Events"
      subtitle="Create, edit, publish, unpublish, or archive any event across the platform."
      darkSidebar
      items={ADMIN_NAV}
    >
      <div className="mb-5 flex justify-end">
        <Link to="/admin/events/create" className="btn-coral text-xs">
          + Create Event as Admin
        </Link>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <SeaturaLoader />
      ) : (
        <div className="card-editorial overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">City</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Capacity</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 tabular-nums">
              {events.map((ev) => {
                const autoClosed = isEventBookingClosed(ev);
                return (
                  <tr key={ev.eventId}>
                    <td className="px-4 py-3 font-medium text-moss">{ev.title}</td>
                    <td className="px-4 py-3">{ev.city}</td>
                    <td className="px-4 py-3 font-semibold">
                      {formatSeatPrice(ev.pricePerSeat, ev.currency)}
                    </td>
                    <td className="px-4 py-3">{ev.capacity}</td>
                    <td className="px-4 py-3">{ev.availableSeats}</td>
                    <td className="px-4 py-3">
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
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-3">
                        <Link
                          to={`/events/${ev.eventId}`}
                          className="font-medium text-stone-600 hover:text-moss"
                        >
                          View
                        </Link>
                        <Link
                          to={`/admin/events/${ev.eventId}/edit`}
                          className="font-medium text-moss hover:text-coral"
                        >
                          Edit
                        </Link>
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
                            {ev.status === 'closed' ? 'Reopen' : 'Close'}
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

export const AdminBookingsPage: React.FC = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ticketRef, setTicketRef] = useState('');
  const [checkMsg, setCheckMsg] = useState<string | null>(null);
  const [checkBusy, setCheckBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setBookings(await getAdminBookingsApi());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketRef.trim()) return;
    setCheckBusy(true);
    setCheckMsg(null);
    setError(null);
    try {
      const res = await verifyTicketCheckInApi(ticketRef.trim());
      setCheckMsg(
        res.alreadyCheckedIn
          ? `Already checked in: ${res.booking.bookingReference}`
          : `Admitted ${res.booking.bookingReference} (${res.booking.seatCount} seats)!`
      );
      setTicketRef('');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ticket check-in failed.');
    } finally {
      setCheckBusy(false);
    }
  };

  return (
    <DashboardShell
      title="All Platform Bookings & Gate Override"
      subtitle="Verify tickets across any event, export CSV, or issue administrative cancellations & refunds."
      darkSidebar
      workspaceBadge="Admin Command"
      items={ADMIN_NAV}
    >
      <form onSubmit={handleCheckIn} className="card-editorial mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-moss">
          <QrCode size={17} className="text-coral" />
          <span>Admin Gate Ticket Override</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={ticketRef}
            onChange={(e) => setTicketRef(e.target.value)}
            placeholder="SEA-XXXX-XXXXXX"
            className="input-editorial w-48 font-mono text-xs uppercase"
          />
          <button type="submit" disabled={checkBusy} className="btn-coral py-2 px-4 text-xs">
            {checkBusy ? 'Checking…' : 'Verify & Admit'}
          </button>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                'seatura-admin-bookings.csv',
                bookings.map((b) => ({
                  bookingReference: b.bookingReference,
                  eventTitle: b.eventTitle,
                  seatCount: b.seatCount,
                  seats: (b.seatLabels || []).join('; '),
                  totalAmount: b.totalAmount ?? 0,
                  status: b.status,
                  confirmedAt: new Date(b.confirmedAt).toISOString(),
                }))
              )
            }
            className="btn-secondary py-2 px-4 text-xs"
          >
            <Download size={14} /> CSV
          </button>
        </div>
      </form>
      {checkMsg && (
        <div className="mb-4 flex items-center gap-2 rounded-xl bg-status-success/10 p-3 text-xs text-status-success">
          <CheckCircle2 size={15} /> {checkMsg}
        </div>
      )}
      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <SeaturaLoader />
      ) : (
        <div className="card-editorial overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Seats</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 tabular-nums">
              {bookings.map((b) => (
                <tr key={b.bookingId}>
                  <td className="px-4 py-3 font-mono font-semibold">{b.bookingReference}</td>
                  <td className="px-4 py-3">{b.eventTitle}</td>
                  <td className="px-4 py-3">
                    {b.seatCount}
                    {b.seatLabels && b.seatLabels.length > 0
                      ? ` (${b.seatLabels.join(', ')})`
                      : ''}
                  </td>
                  <td className="px-4 py-3 font-semibold">
                    {formatSeatPrice(b.totalAmount, b.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={b.status} />
                  </td>
                  <td className="px-4 py-3">
                    {b.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            setError(null);
                            await cancelBookingApi(b.bookingId, 'Admin override cancellation');
                            await load();
                          } catch (err: unknown) {
                            setError(
                              err instanceof Error ? err.message : 'Unable to cancel booking.'
                            );
                          }
                        }}
                        className="font-medium text-status-error hover:underline"
                      >
                        Admin Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardShell>
  );
};

export const AdminPaymentsPage: React.FC = () => {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setPayments(await getAdminPaymentsApi());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load payment records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = payments.filter(
    (p) =>
      p.transactionRef.toLowerCase().includes(search.toLowerCase()) ||
      p.bookingReference.toLowerCase().includes(search.toLowerCase()) ||
      p.eventTitle.toLowerCase().includes(search.toLowerCase()) ||
      (p.userEmail || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalPaid = payments
    .filter((p) => p.status === 'paid')
    .reduce((s, p) => s + Number(p.amount ?? 0), 0);
  const totalRefunded = payments
    .filter((p) => p.status === 'refunded')
    .reduce((s, p) => s + Number(p.amount ?? 0), 0);

  return (
    <DashboardShell
      title="Platform Payments Ledger"
      subtitle="Full oversight of UPI QR, Card, and NetBanking transactions and refunds."
      darkSidebar
      items={ADMIN_NAV}
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card-editorial p-5">
          <p className="text-xs text-stone-600">Total Captured</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-status-success tabular-nums">
            {formatSeatPrice(totalPaid, 'INR')}
          </p>
        </div>
        <div className="card-editorial p-5">
          <p className="text-xs text-stone-600">Total Refunded</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-status-error tabular-nums">
            {formatSeatPrice(totalRefunded, 'INR')}
          </p>
        </div>
        <div className="card-editorial p-5">
          <p className="text-xs text-stone-600">Total Transactions</p>
          <p className="mt-1 font-serif text-2xl font-semibold text-moss tabular-nums">
            {payments.length}
          </p>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search txn ref, booking, event, email…"
          className="input-editorial max-w-sm"
        />
        <button
          type="button"
          onClick={() =>
            exportRowsToCsv(
              'seatura-admin-payments.csv',
              filtered.map((p) => ({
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
          <Download size={14} /> Export CSV
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <SeaturaLoader />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="booking"
          title="No payment transactions found"
          description="Payment transactions appear here once holds are confirmed through checkout."
        />
      ) : (
        <div className="card-editorial overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Transaction Ref</th>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Attendee</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 tabular-nums">
              {filtered.map((p) => (
                <tr key={p.paymentId}>
                  <td className="px-4 py-3 font-mono font-semibold">{p.transactionRef}</td>
                  <td className="px-4 py-3 font-mono">{p.bookingReference}</td>
                  <td className="px-4 py-3">{p.eventTitle}</td>
                  <td className="px-4 py-3">{p.userEmail || p.userId}</td>
                  <td className="px-4 py-3 uppercase">
                    {p.method.replace('_', ' ')}
                    {p.cardLast4 ? ` (••${p.cardLast4})` : ''}
                  </td>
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

export const AdminInventoryPage: React.FC = () => {
  const [rows, setRows] = useState<InventoryReconciliationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [repairingAll, setRepairingAll] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const reports = await reconcileAllEventsApi(false);
      setRows(reports);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to audit event inventory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <DashboardShell
      title="Inventory Reconciliation"
      subtitle="Verifies availableSeats === capacity - activeHeldSeats - confirmedSeats against hold/booking ledgers."
      darkSidebar
      items={ADMIN_NAV}
    >
      <div className="mb-5 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={load} className="btn-secondary py-2 px-4 text-xs">
          <RefreshCw size={14} /> Re-Audit All Events
        </button>
        <button
          type="button"
          disabled={repairingAll}
          onClick={async () => {
            setRepairingAll(true);
            try {
              setRows(await reconcileAllEventsApi(true));
              setError(null);
            } catch (err: unknown) {
              setError(err instanceof Error ? err.message : 'Bulk reconciliation failed.');
            } finally {
              setRepairingAll(false);
            }
          }}
          className="btn-coral py-2 px-4 text-xs"
        >
          {repairingAll ? 'Reconciling…' : 'Repair All Mismatches'}
        </button>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <SeaturaLoader label="Auditing event inventory ledgers…" />
      ) : (
        <div className="card-editorial overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Capacity</th>
                <th className="px-4 py-3">Active Holds</th>
                <th className="px-4 py-3">Confirmed</th>
                <th className="px-4 py-3">Calculated Avail</th>
                <th className="px-4 py-3">Stored Avail</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Utility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 tabular-nums">
              {rows.map((r) => (
                <tr key={r.eventId} className={!r.reconciled ? 'bg-status-error/5' : undefined}>
                  <td className="px-4 py-3 font-medium text-moss">{r.title}</td>
                  <td className="px-4 py-3">{r.capacity}</td>
                  <td className="px-4 py-3">{r.activeHeldSeats}</td>
                  <td className="px-4 py-3">{r.confirmedSeats}</td>
                  <td className="px-4 py-3 font-semibold">{r.calculatedAvailableSeats}</td>
                  <td className="px-4 py-3 font-semibold">{r.storedAvailableSeats}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.reconciled ? 'confirmed' : 'cancelled'} />
                  </td>
                  <td className="px-4 py-3">
                    {!r.reconciled ? (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            setError(null);
                            await reconcileEventInventoryApi(r.eventId, true);
                            await load();
                          } catch (err: unknown) {
                            setError(
                              err instanceof Error ? err.message : 'Reconciliation repair failed.'
                            );
                          }
                        }}
                        className="btn-coral py-1.5 px-3 text-[11px]"
                      >
                        Repair Server-Side
                      </button>
                    ) : (
                      <span className="text-status-success font-medium">Balanced</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardShell>
  );
};

export const AdminAuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getAuditLogsApi()
      .then(setLogs)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Unable to load audit logs.')
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardShell title="System Audit Logs" darkSidebar items={ADMIN_NAV}>
      {error && <ErrorBanner message={error} />}
      {loading ? (
        <SeaturaLoader />
      ) : (
        <div className="card-editorial overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Resource</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {logs.map((l) => (
                <tr key={l.logId}>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {new Date(l.timestamp).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-semibold text-moss">{l.action}</td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    {l.actorRole} ({l.actorId})
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    {l.resourceType}/{l.resourceId}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardShell>
  );
};

export const AdminSettingsPage: React.FC = () => {
  const [holdTtlSec, setHoldTtlSec] = useState('120');
  const [maxSeats, setMaxSeats] = useState('500');
  const [defaultCurrency, setDefaultCurrency] = useState('INR');
  const [bannerText, setBannerText] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getSystemSettingsApi()
      .then((list) => {
        const ttl = list.find((s) => s.key === 'holdDurationSeconds');
        const max = list.find((s) => s.key === 'maxSeatsPerHold');
        const cur = list.find((s) => s.key === 'defaultCurrency');
        const banner = list.find((s) => s.key === 'announcementBanner');
        if (ttl) setHoldTtlSec(String(ttl.value));
        if (max) setMaxSeats(String(max.value));
        if (cur) setDefaultCurrency(String(cur.value));
        if (banner) setBannerText(String(banner.value));
      })
      .catch(() => undefined);
  }, []);

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await Promise.all([
        updateSystemSettingApi('holdDurationSeconds', Number(holdTtlSec) || 120),
        updateSystemSettingApi('maxSeatsPerHold', Number(maxSeats) || 500),
        updateSystemSettingApi('defaultCurrency', defaultCurrency),
        updateSystemSettingApi('announcementBanner', bannerText),
      ]);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell
      title="Platform & Role Settings"
      subtitle="Configure global booking policies, hold duration, currency defaults, and announcements."
      darkSidebar
      items={ADMIN_NAV}
    >
      <form onSubmit={handleSaveAll} className="card-editorial max-w-xl space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-moss">
              Default Hold Duration (seconds)
            </label>
            <input
              type="number"
              value={holdTtlSec}
              onChange={(e) => setHoldTtlSec(e.target.value)}
              className="input-editorial mt-1.5 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-moss">Max Seats Per Hold</label>
            <input
              type="number"
              value={maxSeats}
              onChange={(e) => setMaxSeats(e.target.value)}
              className="input-editorial mt-1.5 tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-moss">Default Currency</label>
          <select
            value={defaultCurrency}
            onChange={(e) => setDefaultCurrency(e.target.value)}
            className="input-editorial mt-1.5"
          >
            <option value="INR">INR (₹)</option>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-moss">
            Platform Notice Banner (optional)
          </label>
          <input
            type="text"
            value={bannerText}
            onChange={(e) => setBannerText(e.target.value)}
            placeholder="e.g., Snovasys Hiring Challenge Live Evaluation Window"
            className="input-editorial mt-1.5"
          />
        </div>

        {saved && (
          <p className="text-xs text-status-success">
            All platform settings saved and logged to auditLogs.
          </p>
        )}
        <button type="submit" disabled={saving} className="btn-coral">
          {saving ? 'Saving…' : 'Save All Settings'}
        </button>
      </form>
    </DashboardShell>
  );
};

export const AdminEventFormPage: React.FC<{ mode: 'create' | 'edit' }> = ({ mode }) => (
  <EventFormPage
    mode={mode}
    navOverride={ADMIN_NAV}
    backPath="/admin/events"
    workspaceBadge="Admin Command"
  />
);

export const AdminLiveMonitorPage: React.FC = () => {
  const [events, setEvents] = useState<SeaturaEvent[]>([]);
  const [holds, setHolds] = useState<SeatHold[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [streamError, setStreamError] = useState<string | null>(null);

  useEffect(() => {
    if (!firestoreDb) return;
    const u1 = onSnapshot(
      collection(firestoreDb, 'events'),
      (snap) => {
        setEvents(
          snap.docs
            .map((d) => d.data() as SeaturaEvent)
            .sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0))
        );
      },
      (err) => setStreamError(err.message)
    );
    const u2 = onSnapshot(
      collection(firestoreDb, 'holds'),
      (snap) => {
        setHolds(
          snap.docs
            .map((d) => d.data() as SeatHold)
            .filter((h) => h.status === 'active' && h.expiresAt > Date.now())
            .sort((a, b) => b.createdAt - a.createdAt)
        );
      },
      (err) => setStreamError(err.message)
    );
    const u3 = onSnapshot(
      collection(firestoreDb, 'bookings'),
      (snap) => {
        setBookings(
          snap.docs
            .map((d) => d.data() as Booking)
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, 12)
        );
      },
      (err) => setStreamError(err.message)
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  const totalCap = events.reduce((s, e) => s + Number(e.capacity ?? 0), 0);
  const totalConfirmed = events.reduce((s, e) => s + Number(e.confirmedSeats ?? 0), 0);
  const totalHeld = events.reduce((s, e) => s + Number(e.activeHeldSeats ?? 0), 0);
  const liveVolume = bookings
    .filter((b) => b.status === 'confirmed')
    .reduce((s, b) => s + Number(b.totalAmount ?? 0), 0);

  return (
    <DashboardShell
      title="Live Telemetry Monitor"
      subtitle="Zero-polling real-time Firestore stream of seat locks, active 120s holds, and bookings."
      darkSidebar
      workspaceBadge="Admin Command"
      items={ADMIN_NAV}
    >
      {streamError && (
        <div className="mb-5">
          <ErrorBanner message={streamError} />
        </div>
      )}

      <div className="mb-6">
        <SolarisDashboardVisual
          role="admin"
          greeting="Real-Time Firestore Stream"
          headlineStatLabel="Live Seats Locked + Confirmed"
          headlineStatValue={`${totalHeld + totalConfirmed}/${totalCap}`}
          headlineSubtext={`${events.length} events streamed via onSnapshot • ${holds.length} active checkout hold(s)`}
          accentCardTitle="Streamed Confirmed Volume"
          accentCardValue={formatSeatPrice(liveVolume, 'INR')}
          accentCardSubtitle={`${bookings.length} recent bookings updated in real time`}
          gaugeLabel="Real-Time Occupancy"
          gaugePercent={totalCap > 0 ? Math.round(((totalConfirmed + totalHeld) / totalCap) * 100) : 0}
          gaugeDetailA={`${totalConfirmed} Confirmed Seats`}
          gaugeDetailB={`${totalHeld} Active Held Seats`}
          callouts={[
            { label: 'Events Live', value: `${events.length} tracked`, accent: 'emerald' },
            { label: 'Active Holds', value: `${holds.length} holds`, accent: 'amber' },
            { label: 'Bookings Feed', value: `${bookings.length} latest`, accent: 'cyan' },
            { label: 'Zero Polling', value: 'onSnapshot Active', accent: 'coral' },
          ]}
          pillars={events.slice(0, 5).map((ev, i) => ({
            label: ev.city || ev.title,
            value: ev.confirmedSeats + ev.activeHeldSeats,
            maxValue: Math.max(8, Math.round(ev.capacity * 0.25)),
            displayValue: `${ev.confirmedSeats + ev.activeHeldSeats}/${ev.capacity}`,
            color: i % 2 === 0 ? '#10B981' : '#FF5C7A',
          }))}
          feedTitle="Streaming Bookings"
          feedItems={bookings.slice(0, 4).map((b) => ({
            id: b.bookingId,
            title: b.bookingReference,
            detail: `${b.eventTitle || b.eventId} • ${b.seatCount} seats`,
            status: b.status === 'confirmed' ? 'success' : 'warning',
          }))}
          waveValues={[15, 30, 26, 48, 42, Math.max(55, (totalConfirmed + totalHeld) * 6)]}
        />
      </div>

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-3 mb-6">
        <div className="card-editorial p-5">
          <p className="text-xs text-stone-600">Tracked Events Live</p>
          <p className="mt-1 font-serif text-3xl font-semibold text-moss tabular-nums">
            {events.length}
          </p>
        </div>
        <div className="card-editorial p-5">
          <p className="text-xs text-stone-600">Active Unexpired Holds</p>
          <p className="mt-1 font-serif text-3xl font-semibold text-coral tabular-nums">
            {holds.length}
          </p>
        </div>
        <div className="card-editorial p-5">
          <p className="text-xs text-stone-600">Latest Bookings Stream</p>
          <p className="mt-1 font-serif text-3xl font-semibold text-status-success tabular-nums">
            {bookings.length}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card-editorial p-5">
          <h2 className="font-serif text-xl font-semibold text-moss">Live Active 120s Holds</h2>
          <div className="mt-4 space-y-2.5 text-xs">
            {holds.length === 0 ? (
              <p className="text-stone-500">No active holds currently locked.</p>
            ) : (
              holds.map((h) => (
                <div
                  key={h.holdId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3"
                >
                  <div>
                    <p className="font-semibold text-moss">{h.eventTitle || h.eventId}</p>
                    <p className="text-[11px] text-stone-500">
                      {h.seatCount} seat(s)
                      {h.selectedSeats?.length ? ` (${h.selectedSeats.join(', ')})` : ''}
                    </p>
                  </div>
                  <StatusBadge status="active" />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card-editorial p-5">
          <h2 className="font-serif text-xl font-semibold text-moss">Real-Time Bookings Feed</h2>
          <div className="mt-4 space-y-2.5 text-xs">
            {bookings.length === 0 ? (
              <p className="text-stone-500">Waiting for incoming bookings…</p>
            ) : (
              bookings.map((b) => (
                <div
                  key={b.bookingId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3"
                >
                  <div>
                    <p className="font-mono font-semibold text-moss">{b.bookingReference}</p>
                    <p className="text-[11px] text-stone-500">
                      {b.eventTitle} &bull; {b.seatCount} seat(s)
                    </p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
};
