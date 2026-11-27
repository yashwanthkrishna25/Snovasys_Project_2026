import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { DashboardShell, type SidebarItem } from '@/components/dashboard/DashboardShell';
import { EmptyState, ErrorBanner, StatusBadge } from '@/components/ui/UIPrimitives';
import { eventFormSchema } from '@/schemas/validation';
import { getOrganizerDashboardApi } from '@/services/booking/bookingService';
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

const ORGANIZER_NAV: SidebarItem[] = [
  { to: '/organizer/dashboard', label: 'Overview', icon: 'dashboard', end: true },
  { to: '/organizer/events', label: 'My Events', icon: 'calendar' },
  { to: '/organizer/events/create', label: 'Create Event', icon: 'ticket' },
  { to: '/organizer/bookings', label: 'Bookings', icon: 'booking' },
  { to: '/organizer/analytics', label: 'Analytics', icon: 'analytics' },
];

export const OrganizerDashboardPage: React.FC = () => {
  const [data, setData] = useState<OrganizerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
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

  return (
    <DashboardShell
      title="Organizer Studio"
      subtitle="Create limited-capacity experiences and monitor live reservation throughput."
      items={ORGANIZER_NAV}
    >
      {loading ? (
        <SeaturaLoader label="Loading organizer telemetry…" />
      ) : error || !data ? (
        <ErrorBanner message={error || 'Unable to load organizer metrics.'} onRetry={load} />
      ) : (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: 'Total Events', val: data.metrics.totalEvents },
              { label: 'Published Events', val: data.metrics.publishedEvents },
              { label: 'Total Capacity', val: data.metrics.totalCapacity },
              { label: 'Active Held Seats', val: data.metrics.activeHeldSeats },
              { label: 'Confirmed Seats', val: data.metrics.confirmedSeats },
              { label: 'Available Seats', val: data.metrics.availableSeats },
            ].map((m) => (
              <div key={m.label} className="card-editorial p-5">
                <p className="text-xs font-medium text-stone-600">{m.label}</p>
                <p className="mt-2 font-serif text-3xl font-semibold text-moss tabular-nums">
                  {m.val}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-serif text-xl font-semibold text-moss">Recent Event Bookings</h2>
            <Link to="/organizer/events/create" className="btn-coral py-2.5 px-5 text-xs">
              + Create New Event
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
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {data.recentBookings.slice(0, 10).map((b) => (
                    <tr key={b.bookingId}>
                      <td className="px-4 py-3 font-mono font-semibold">{b.bookingReference}</td>
                      <td className="px-4 py-3">{b.eventTitle}</td>
                      <td className="px-4 py-3 tabular-nums">{b.seatCount}</td>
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
      subtitle="Publish, edit capacity safely, or archive owned events."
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
          description="Create your first limited-capacity event to start accepting reservations."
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
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Capacity</th>
                <th className="px-4 py-3 font-semibold">Held / Confirmed</th>
                <th className="px-4 py-3 font-semibold">Available</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {data.events.map((ev) => (
                <tr key={ev.eventId}>
                  <td className="px-4 py-3 font-medium text-moss">{ev.title}</td>
                  <td className="px-4 py-3 tabular-nums">{ev.eventDate}</td>
                  <td className="px-4 py-3 tabular-nums">{ev.capacity}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {ev.activeHeldSeats} / {ev.confirmedSeats}
                  </td>
                  <td className="px-4 py-3 font-semibold text-coral tabular-nums">
                    {ev.availableSeats}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={ev.status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/organizer/events/${ev.eventId}/edit`}
                        className="font-medium text-moss hover:text-coral"
                      >
                        Edit
                      </Link>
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
                    </div>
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

export const EventFormPage: React.FC<{ mode: 'create' | 'edit' }> = ({ mode }) => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(mode === 'edit');
  const [serverError, setServerError] = useState<string | null>(null);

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
    capacity: number;
    status: 'draft' | 'published';
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      category: 'Music',
      status: 'published',
      capacity: 100,
      startTime: '19:00',
      endTime: '22:00',
      coverImage:
        'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
    },
  });

  useEffect(() => {
    if (mode !== 'edit' || !eventId) return;
    getEventDetailsApi(eventId)
      .then((ev) => {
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
          capacity: ev.capacity,
          status: ev.status === 'draft' ? 'draft' : 'published',
        });
      })
      .catch((err) => setServerError(err instanceof Error ? err.message : 'Failed to load event.'))
      .finally(() => setLoading(false));
  }, [mode, eventId, reset]);

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      if (mode === 'create') {
        await createEventApi({
          ...values,
          category: values.category as EventCategory,
        });
      } else if (eventId) {
        await updateEventApi({
          eventId,
          ...values,
          category: values.category as EventCategory,
        });
      }
      navigate('/organizer/events');
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Unable to save event.');
    }
  };

  return (
    <DashboardShell
      title={mode === 'create' ? 'Create New Event' : 'Edit Event'}
      subtitle="Capacity updates are validated transactionally against active holds and confirmed seats."
      items={ORGANIZER_NAV}
    >
      {loading ? (
        <SeaturaLoader />
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="card-editorial max-w-3xl space-y-5 p-6 sm:p-8">
          {serverError && <ErrorBanner message={serverError} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-moss">Event Title</label>
              <input {...register('title')} className="input-editorial mt-1.5" placeholder="Symphony Under The Stars" />
              {errors.title && <p className="mt-1 text-xs text-status-error">{errors.title.message}</p>}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-moss">Description</label>
              <textarea
                rows={4}
                {...register('description')}
                className="input-editorial mt-1.5"
                placeholder="Describe the experience, lineup, and venue acoustics…"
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
              <input type="number" min={1} step={1} {...register('capacity')} className="input-editorial mt-1.5 tabular-nums" />
              {errors.capacity && (
                <p className="mt-1 text-xs text-status-error">{errors.capacity.message}</p>
              )}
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

            <div>
              <label className="block text-xs font-medium text-moss">Venue</label>
              <input {...register('venue')} className="input-editorial mt-1.5" placeholder="Grand Lyric Hall" />
              {errors.venue && <p className="mt-1 text-xs text-status-error">{errors.venue.message}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-moss">City</label>
                <input {...register('city')} className="input-editorial mt-1.5" placeholder="Bengaluru" />
              </div>
              <div>
                <label className="block text-xs font-medium text-moss">Country</label>
                <input {...register('country')} className="input-editorial mt-1.5" placeholder="India" />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-moss">Cover Image URL</label>
              <input type="url" {...register('coverImage')} className="input-editorial mt-1.5" />
              {errors.coverImage && (
                <p className="mt-1 text-xs text-status-error">{errors.coverImage.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-moss">Publication Status</label>
              <select {...register('status')} className="input-editorial mt-1.5">
                <option value="published">Published (Live for booking)</option>
                <option value="draft">Draft (Hidden)</option>
              </select>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="submit" disabled={isSubmitting} className="btn-coral">
              {isSubmitting ? 'Saving…' : mode === 'create' ? 'Create Event' : 'Save Changes'}
            </button>
            <Link to="/organizer/events" className="btn-secondary">
              Cancel
            </Link>
          </div>
        </form>
      )}
    </DashboardShell>
  );
};

export const OrganizerBookingsPage: React.FC = () => {
  const [data, setData] = useState<OrganizerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <DashboardShell
      title="Event Bookings & Active Holds"
      subtitle="Live reservation ledger for events you organize."
      items={ORGANIZER_NAV}
    >
      {loading ? (
        <SeaturaLoader />
      ) : error || !data ? (
        <ErrorBanner message={error || 'Unable to fetch bookings.'} onRetry={load} />
      ) : (
        <div className="space-y-8">
          <div className="card-editorial overflow-x-auto">
            <div className="border-b border-stone-200 px-5 py-4">
              <h2 className="font-serif text-lg font-semibold text-moss">Confirmed &amp; Cancelled Bookings</h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-600">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Seats</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Confirmed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {data.recentBookings.map((b) => (
                  <tr key={b.bookingId}>
                    <td className="px-4 py-3 font-mono font-semibold">{b.bookingReference}</td>
                    <td className="px-4 py-3">{b.eventTitle}</td>
                    <td className="px-4 py-3 tabular-nums">{b.seatCount}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={b.status} />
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

export const OrganizerAnalyticsPage: React.FC = () => {
  const [data, setData] = useState<OrganizerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getOrganizerDashboardApi()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardShell
      title="Event Utilization Analytics"
      subtitle="Seat fill ratios across your hosted events."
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
        <div className="card-editorial space-y-5 p-6">
          {data.events.map((ev) => {
            const used = ev.confirmedSeats + ev.activeHeldSeats;
            const pct = ev.capacity > 0 ? Math.round((used / ev.capacity) * 100) : 0;
            return (
              <div key={ev.eventId}>
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-moss">{ev.title}</span>
                  <span className="text-stone-600 tabular-nums">
                    {used} / {ev.capacity} ({pct}%)
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-stone-200">
                  <div className="h-full rounded-full bg-coral" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
};

