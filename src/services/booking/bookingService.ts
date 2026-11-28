import {
  collection,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { callCloudFunction, firestoreDb } from '@/services/firebase/config';
import {
  clearConfirmationIdempotencyKey,
  getOrCreateConfirmationIdempotencyKey,
} from '@/services/booking/idempotency';
import type {
  AdminDashboardData,
  AuditLog,
  Booking,
  InventoryReconciliationRow,
  NotificationItem,
  OrganizerDashboardData,
  PaymentMethod,
  PaymentRecord,
  SeatHold,
  SeaturaEvent,
  UserProfile,
} from '@/types/domain';

export async function createHoldApi(
  eventId: string,
  seatCount: number,
  selectedSeats?: string[]
): Promise<{ hold: SeatHold; serverTime: number }> {
  return callCloudFunction('createHold', {
    eventId,
    seatCount,
    ...(selectedSeats && selectedSeats.length > 0 ? { selectedSeats } : {}),
  });
}

export async function confirmHoldApi(
  holdId: string,
  paymentOptions?: {
    paymentMethod?: PaymentMethod;
    cardLast4?: string | null;
    upiId?: string | null;
  }
): Promise<{ booking: Booking; idempotentReplay: boolean }> {
  const idempotencyKey = getOrCreateConfirmationIdempotencyKey(holdId);
  try {
    const res = await callCloudFunction<
      {
        holdId: string;
        idempotencyKey: string;
        paymentMethod?: PaymentMethod;
        cardLast4?: string | null;
        upiId?: string | null;
      },
      { booking: Booking; idempotentReplay: boolean }
    >('confirmHold', {
      holdId,
      idempotencyKey,
      ...paymentOptions,
    });
    clearConfirmationIdempotencyKey(holdId);
    return res;
  } catch (err: unknown) {
    // Only clear key on non-retryable terminal errors; keep it for network/unavailable/aborted retries
    const code = (err as { code?: string })?.code ?? '';
    if (
      code.includes('failed-precondition') ||
      code.includes('permission-denied') ||
      code.includes('not-found')
    ) {
      clearConfirmationIdempotencyKey(holdId);
    }
    throw err;
  }
}

export async function cancelHoldApi(holdId: string): Promise<{ holdId: string; status: string }> {
  clearConfirmationIdempotencyKey(holdId);
  return callCloudFunction('cancelHold', { holdId });
}

export async function cancelBookingApi(
  bookingId: string,
  reason?: string
): Promise<{ bookingId: string; status: string }> {
  return callCloudFunction('cancelBooking', { bookingId, reason });
}

export async function getMyBookingsApi(): Promise<Booking[]> {
  const { bookings } = await callCloudFunction<undefined, { bookings: Booking[] }>(
    'getMyBookings'
  );
  return bookings;
}

export async function getMyPaymentsApi(): Promise<PaymentRecord[]> {
  const { payments } = await callCloudFunction<undefined, { payments: PaymentRecord[] }>(
    'getMyPayments'
  );
  return payments;
}

export async function getAdminPaymentsApi(): Promise<PaymentRecord[]> {
  const { payments } = await callCloudFunction<undefined, { payments: PaymentRecord[] }>(
    'getAdminPayments'
  );
  return payments;
}

export async function chatAssistantApi(payload: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  currentPath?: string;
}): Promise<{
  reply: string;
  model: string;
  suggestedActions?: Array<{ label: string; to: string }>;
}> {
  return callCloudFunction('chatAssistant', payload);
}

export async function toggleSavedEventApi(
  eventId: string
): Promise<{ savedEventIds: string[]; saved: boolean }> {
  return callCloudFunction('toggleSavedEvent', { eventId });
}

export async function verifyTicketCheckInApi(
  bookingReference: string
): Promise<{ booking: Booking; alreadyCheckedIn: boolean }> {
  return callCloudFunction('verifyTicketCheckIn', { bookingReference });
}

export async function broadcastNotificationApi(payload: {
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  targetRole: 'all' | 'user' | 'organizer';
}): Promise<{ sentCount: number }> {
  return callCloudFunction('broadcastNotification', payload);
}

export async function reconcileAllEventsApi(
  applyFix = false
): Promise<InventoryReconciliationRow[]> {
  const { reports } = await callCloudFunction<
    { applyFix: boolean },
    { reports: InventoryReconciliationRow[] }
  >('reconcileAllEvents', { applyFix });
  return reports;
}

export async function getMyHoldsApi(): Promise<{ holds: SeatHold[]; serverTime: number }> {
  return callCloudFunction('getMyHolds');
}

export function subscribeMyBookings(
  userId: string,
  onData: (bookings: Booking[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!firestoreDb || !userId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(firestoreDb, 'bookings'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs
          .map((d) => d.data() as Booking)
          .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0))
      ),
    (err) => onError?.(err)
  );
}

export function subscribeMyHolds(
  userId: string,
  onData: (holds: SeatHold[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!firestoreDb || !userId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(firestoreDb, 'holds'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs
          .map((d) => d.data() as SeatHold)
          .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0))
      ),
    (err) => onError?.(err)
  );
}

export function subscribeMyNotifications(
  userId: string,
  onData: (items: NotificationItem[]) => void
): Unsubscribe {
  if (!firestoreDb || !userId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(firestoreDb, 'notifications'), where('userId', '==', userId));
  return onSnapshot(q, (snap) =>
    onData(
      snap.docs
        .map((d) => d.data() as NotificationItem)
        .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0))
    )
  );
}

export async function markNotificationReadApi(notificationId: string): Promise<void> {
  await callCloudFunction('markNotificationRead', { notificationId });
}

// Organizer & Admin APIs
export async function getOrganizerDashboardApi(): Promise<OrganizerDashboardData> {
  return callCloudFunction('getOrganizerDashboard');
}

export async function getAdminDashboardApi(): Promise<AdminDashboardData> {
  return callCloudFunction('getAdminDashboard');
}

export async function getAdminUsersApi(): Promise<UserProfile[]> {
  const { users } = await callCloudFunction<undefined, { users: UserProfile[] }>('getAdminUsers');
  return users;
}

export async function getAdminEventsApi(): Promise<SeaturaEvent[]> {
  const { events } = await callCloudFunction<undefined, { events: SeaturaEvent[] }>(
    'getAdminEvents'
  );
  return events;
}

export async function getAdminBookingsApi(): Promise<Booking[]> {
  const { bookings } = await callCloudFunction<undefined, { bookings: Booking[] }>(
    'getAdminBookings'
  );
  return bookings;
}

export async function getAuditLogsApi(): Promise<AuditLog[]> {
  const { logs } = await callCloudFunction<undefined, { logs: AuditLog[] }>('getAuditLogs');
  return logs;
}

export async function assignOrganizerRoleApi(
  targetUid: string,
  role: 'user' | 'organizer'
): Promise<void> {
  await callCloudFunction('assignOrganizerRole', { targetUid, role });
}

export async function suspendUserApi(targetUid: string, suspended: boolean): Promise<void> {
  await callCloudFunction('suspendUser', { targetUid, suspended });
}

export async function reconcileEventInventoryApi(
  eventId: string,
  applyFix = false
): Promise<InventoryReconciliationRow> {
  const { report } = await callCloudFunction<
    { eventId: string; applyFix: boolean },
    { report: InventoryReconciliationRow }
  >('reconcileEventInventory', { eventId, applyFix });
  return report;
}

export async function getSystemSettingsApi(): Promise<
  Array<{ key: string; value: string | number | boolean; updatedAt: number }>
> {
  const { settings } = await callCloudFunction<
    undefined,
    { settings: Array<{ key: string; value: string | number | boolean; updatedAt: number }> }
  >('getSystemSettings');
  return settings;
}

export async function updateSystemSettingApi(
  key: string,
  value: string | number | boolean
): Promise<void> {
  await callCloudFunction('updateSystemSetting', { key, value });
}

