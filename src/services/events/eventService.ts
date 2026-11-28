import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { callCloudFunction, firestoreDb } from '@/services/firebase/config';
import type { EventCategory, SeaturaEvent } from '@/types/domain';

export function subscribePublishedEvents(
  onData: (events: SeaturaEvent[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!firestoreDb) {
    onData([]);
    return () => {};
  }

  const q = query(
    collection(firestoreDb, 'events'),
    where('status', '==', 'published'),
    orderBy('eventDate', 'asc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as SeaturaEvent);
      onData(items);
    },
    (err) => {
      onError?.(err);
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
  status?: 'draft' | 'published';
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

export async function publishEventApi(eventId: string, published: boolean): Promise<SeaturaEvent> {
  const { event } = await callCloudFunction<
    { eventId: string; published: boolean },
    { event: SeaturaEvent }
  >('publishEvent', { eventId, published });
  return event;
}

export async function archiveEventApi(eventId: string): Promise<SeaturaEvent> {
  const { event } = await callCloudFunction<{ eventId: string }, { event: SeaturaEvent }>(
    'archiveEvent',
    { eventId }
  );
  return event;
}

