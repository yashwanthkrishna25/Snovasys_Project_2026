import React, { useCallback, useEffect, useState } from 'react';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { DashboardShell, type SidebarItem } from '@/components/dashboard/DashboardShell';
import { ErrorBanner, StatusBadge } from '@/components/ui/UIPrimitives';
import {
  assignOrganizerRoleApi,
  cancelBookingApi,
  getAdminBookingsApi,
  getAdminDashboardApi,
  getAdminEventsApi,
  getAdminUsersApi,
  getAuditLogsApi,
  getSystemSettingsApi,
  reconcileEventInventoryApi,
  suspendUserApi,
  updateSystemSettingApi,
} from '@/services/booking/bookingService';
import { archiveEventApi, publishEventApi } from '@/services/events/eventService';
import type {
  AdminDashboardData,
  AuditLog,
  Booking,
  InventoryReconciliationRow,
  SeaturaEvent,
  UserProfile,
} from '@/types/domain';

const ADMIN_NAV: SidebarItem[] = [
  { to: '/admin/dashboard', label: 'Overview', icon: 'dashboard', end: true },
  { to: '/admin/users', label: 'Users', icon: 'users' },
  { to: '/admin/events', label: 'Events', icon: 'calendar' },
  { to: '/admin/bookings', label: 'Bookings', icon: 'ticket' },
  { to: '/admin/inventory', label: 'Inventory', icon: 'analytics' },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: 'booking' },
  { to: '/admin/settings', label: 'Settings', icon: 'settings' },
];

export const AdminDashboardPage: React.FC = () => {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <DashboardShell
      title="Administration Overview"
      subtitle="Platform-wide telemetry, inventory health, and recent audit activity."
      darkSidebar
      items={ADMIN_NAV}
    >
      {loading ? (
        <SeaturaLoader label="Aggregating Firestore metrics…" />
      ) : error || !data ? (
        <ErrorBanner message={error || 'Failed to load dashboard.'} onRetry={load} />
      ) : (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Total Users', val: data.metrics.totalUsers },
              { label: 'Active Organizers', val: data.metrics.activeOrganizers },
              { label: 'Published Events', val: data.metrics.publishedEvents },
              { label: 'Total Capacity', val: data.metrics.totalCapacity },
              { label: 'Active Held Seats', val: data.metrics.activeHeldSeats },
              { label: 'Confirmed Seats', val: data.metrics.confirmedSeats },
              { label: 'Available Seats', val: data.metrics.availableSeats },
              { label: 'Expired Holds', val: data.metrics.expiredHoldsCount },
            ].map((kpi) => (
              <div key={kpi.label} className="card-editorial p-5">
                <p className="text-xs font-medium text-stone-600">{kpi.label}</p>
                <p className="mt-2 font-serif text-3xl font-semibold text-moss tabular-nums">
                  {kpi.val}
                </p>
              </div>
            ))}
          </div>

          {data.inventoryExceptions.length > 0 && (
            <ErrorBanner
              message={`${data.inventoryExceptions.length} event(s) reported an inventory reconciliation mismatch. Visit the Inventory page to inspect and repair.`}
            />
          )}

          {/* Category distribution chart */}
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
                      <div className="mt-1.5 h-2 w-full rounded-full bg-stone-200">
                        <div className="h-full rounded-full bg-coral" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card-editorial p-6">
              <h2 className="font-serif text-xl font-semibold text-moss">Recent Audit Activity</h2>
              <div className="mt-4 divide-y divide-stone-200 text-xs">
                {data.recentAuditLogs.slice(0, 6).map((log) => (
                  <div key={log.logId} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold text-moss">{log.action}</p>
                      <p className="text-stone-500">
                        {log.resourceType}: {log.resourceId}
                      </p>
                    </div>
                    <span className="text-stone-500">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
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
                    <StatusBadge status={u.status} />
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
    <DashboardShell title="All Platform Events" darkSidebar items={ADMIN_NAV}>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <SeaturaLoader />
      ) : (
        <div className="card-editorial overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Organizer</th>
                <th className="px-4 py-3">Capacity</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {events.map((ev) => (
                <tr key={ev.eventId}>
                  <td className="px-4 py-3 font-medium text-moss">{ev.title}</td>
                  <td className="px-4 py-3">{ev.organizerName}</td>
                  <td className="px-4 py-3 tabular-nums">{ev.capacity}</td>
                  <td className="px-4 py-3 tabular-nums">{ev.availableSeats}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={ev.status} />
                  </td>
                  <td className="px-4 py-3 space-x-3">
                    {ev.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await publishEventApi(ev.eventId, ev.status !== 'published');
                          load();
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
                          await archiveEventApi(ev.eventId);
                          load();
                        }}
                        className="font-medium text-stone-600 hover:text-status-error"
                      >
                        Archive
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

export const AdminBookingsPage: React.FC = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <DashboardShell title="All Platform Bookings" darkSidebar items={ADMIN_NAV}>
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
                <th className="px-4 py-3">User ID</th>
                <th className="px-4 py-3">Seats</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {bookings.map((b) => (
                <tr key={b.bookingId}>
                  <td className="px-4 py-3 font-mono font-semibold">{b.bookingReference}</td>
                  <td className="px-4 py-3">{b.eventTitle}</td>
                  <td className="px-4 py-3 font-mono text-[11px]">{b.userId}</td>
                  <td className="px-4 py-3 tabular-nums">{b.seatCount}</td>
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

export const AdminInventoryPage: React.FC = () => {
  const [rows, setRows] = useState<InventoryReconciliationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const events = await getAdminEventsApi();
      const reports = await Promise.all(
        events.map((ev) => reconcileEventInventoryApi(ev.eventId, false))
      );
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
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getSystemSettingsApi()
      .then((list) => {
        const ttl = list.find((s) => s.key === 'holdDurationSeconds');
        if (ttl) setHoldTtlSec(String(ttl.value));
      })
      .catch(() => undefined);
  }, []);

  return (
    <DashboardShell title="Platform Settings" darkSidebar items={ADMIN_NAV}>
      <div className="card-editorial max-w-lg space-y-4 p-6">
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
        {saved && <p className="text-xs text-status-success">Setting updated in Firestore.</p>}
        <button
          type="button"
          onClick={async () => {
            await updateSystemSettingApi('holdDurationSeconds', Number(holdTtlSec) || 120);
            setSaved(true);
          }}
          className="btn-coral"
        >
          Save Setting
        </button>
      </div>
    </DashboardShell>
  );
};

