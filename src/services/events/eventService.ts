import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { callCloudFunction, firestoreDb } from '@/services/firebase/config';
import type { EventCategory, EventStatus, SeaturaEvent } from '@/types/domain';

let starterCatalogChecked = false;
const EVENTS_CACHE_KEY = 'seatura_events_cache_v1';

export function subscribePublishedEvents(
  onData: (events: SeaturaEvent[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (typeof window !== 'undefined') {
    try {
      const cached = window.sessionStorage.getItem(EVENTS_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as SeaturaEvent[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          onData(parsed);
        }
      }
    } catch {
      // Ignore cache read error
    }
  }

  if (!firestoreDb) {
    onData([]);
    return () => {};
  }

  const q = query(
    collection(firestoreDb, 'events'),
    where('status', 'in', ['published', 'closed'])
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as SeaturaEvent)
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

      if (items.length === 0 && !starterCatalogChecked) {
        starterCatalogChecked = true;
        callCloudFunction('ensureStarterCatalog').catch(() => undefined);
      }

      if (items.length > 0 && typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem(EVENTS_CACHE_KEY, JSON.stringify(items));
        } catch {
          // Ignore quota issues
        }
      }

      onData(items);
    },
    async (err) => {
      try {
        const fallback = await listEventsApi();
        if (fallback.length > 0 && typeof window !== 'undefined') {
          try {
            window.sessionStorage.setItem(EVENTS_CACHE_KEY, JSON.stringify(fallback));
          } catch {
            // Ignore
          }
        }
        onData(fallback);
      } catch {
        onError?.(err);
      }
    }
  );
}

export function subscribeEventById(
  eventId: string,
  onData: (event: SeaturaEvent | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!firestoreDb || !eventId) {
    onData(null);
    return () => {};
  }

  return onSnapshot(
    doc(firestoreDb, 'events', eventId),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as SeaturaEvent) : null);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function listEventsApi(category?: string): Promise<SeaturaEvent[]> {
  const { events } = await callCloudFunction<{ category?: string }, { events: SeaturaEvent[] }>(
    'listEvents',
    category ? { category } : undefined
  );
  return events;
}

export async function getEventDetailsApi(eventId: string): Promise<SeaturaEvent> {
  const { event } = await callCloudFunction<{ eventId: string }, { event: SeaturaEvent }>(
    'getEventDetails',
    { eventId }
  );
  return event;
}

export async function getLiveAvailabilityApi(eventId: string): Promise<{
  eventId: string;
  capacity: number;
  activeHeldSeats: number;
  confirmedSeats: number;
  availableSeats: number;
  expiredCleaned: number;
  serverTime: number;
}> {
  return callCloudFunction('getLiveAvailability', { eventId });
}

export interface CreateEventPayload {
  title: string;
  description: string;
  category: EventCategory;
  coverImage: string;
  gallery?: string[];
  venue: string;
  city: string;
  country: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  pricePerSeat?: number;
  currency?: 'INR' | 'USD' | 'EUR';
  highlights?: string[];
  capacity: number;
  bookingClosesAt?: number | null;
  status?: 'draft' | 'published' | 'closed';
}

export async function createEventApi(payload: CreateEventPayload): Promise<SeaturaEvent> {
  const { event } = await callCloudFunction<CreateEventPayload, { event: SeaturaEvent }>(
    'createEvent',
    payload
  );
  return event;
}

export async function updateEventApi(
  payload: Partial<CreateEventPayload> & { eventId: string }
): Promise<SeaturaEvent> {
  const { event } = await callCloudFunction<typeof payload, { event: SeaturaEvent }>(
    'updateEvent',
    payload
  );
  return event;
}

export async function publishEventApi(
  eventId: string,
  published: boolean,
  status?: EventStatus
): Promise<SeaturaEvent> {
  const { event } = await callCloudFunction<
    { eventId: string; published: boolean; status?: EventStatus },
    { event: SeaturaEvent }
  >('publishEvent', { eventId, published, status });
  return event;
}

export async function archiveEventApi(eventId: string): Promise<SeaturaEvent> {
  const { event } = await callCloudFunction<{ eventId: string }, { event: SeaturaEvent }>(
    'archiveEvent',
    { eventId }
  );
  return event;
}

