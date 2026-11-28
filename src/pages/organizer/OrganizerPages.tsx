import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Copy, Download, QrCode, Upload } from 'lucide-react';
import { SeaturaLoader } from '@/components/branding/SeaturaLogo';
import { DashboardShell, type SidebarItem } from '@/components/dashboard/DashboardShell';
import { formatSeatPrice } from '@/components/events/EventCard';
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
      subtitle="Create limited-capacity events, upload cover photos, and monitor ticket revenue."
      items={ORGANIZER_NAV}
    >
      {loading ? (
        <SeaturaLoader label="Loading organizer telemetry…" />
      ) : error || !data ? (
        <ErrorBanner message={error || 'Unable to load organizer metrics.'} onRetry={load} />
      ) : (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Total Events', val: data.metrics.totalEvents },
              { label: 'Published Events', val: data.metrics.publishedEvents },
              { label: 'Total Capacity', val: data.metrics.totalCapacity },
              { label: 'Active Held Seats', val: data.metrics.activeHeldSeats },
              { label: 'Confirmed Seats', val: data.metrics.confirmedSeats },
              { label: 'Available Seats', val: data.metrics.availableSeats },
              { label: 'Gross Revenue', val: formatSeatPrice(data.metrics.grossRevenue, 'INR') },
              { label: 'Net Captured', val: formatSeatPrice(data.metrics.netRevenue, 'INR') },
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
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 tabular-nums">
              {data.events.map((ev) => (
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
                    <StatusBadge status={ev.status} />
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
                              setError(err instanceof Error ? err.message : 'Unable to archive event.');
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
    status: 'draft' | 'published';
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
      coverImage:
        'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
    },
  });

  const coverPreview = watch('coverImage');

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
          pricePerSeat: ev.pricePerSeat ?? 499,
          currency: (ev.currency as 'INR' | 'USD' | 'EUR') || 'INR',
          highlightsText: (ev.highlights || []).join(', '),
          capacity: ev.capacity,
          status: ev.status === 'draft' ? 'draft' : 'published',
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
          status: values.status,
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
      subtitle="Upload cover photography, configure seat capacity & pricing, and publish live."
      items={ORGANIZER_NAV}
    >
      {loading ? (
        <SeaturaLoader />
      ) : (
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="card-editorial max-w-3xl space-y-5 p-6 sm:p-8"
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
              {coverPreview && (
                <img
                  src={coverPreview}
                  alt="Cover preview"
                  className="h-44 w-full rounded-xl object-cover border border-stone-200"
                />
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
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-moss-800">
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
