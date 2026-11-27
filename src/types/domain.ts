export type UserRole = 'user' | 'organizer' | 'admin';
export type UserStatus = 'active' | 'suspended';

export type EventCategory =
  | 'Music'
  | 'Technology'
  | 'Education'
  | 'Business'
  | 'Sports'
  | 'Workshops'
  | 'Art and Culture'
  | 'Entertainment';

export const EVENT_CATEGORIES: EventCategory[] = [
  'Music',
  'Technology',
  'Education',
  'Business',
  'Sports',
  'Workshops',
  'Art and Culture',
  'Entertainment',
];

export type EventStatus = 'draft' | 'published' | 'archived' | 'cancelled';
export type HoldStatus = 'active' | 'confirmed' | 'cancelled' | 'expired';
export type BookingStatus = 'confirmed' | 'cancelled';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface SeaturaEvent {
  eventId: string;
  title: string;
  slug: string;
  description: string;
  category: EventCategory;
  coverImage: string;
  gallery: string[];
  organizerId: string;
  organizerName: string;
  venue: string;
  city: string;
  country: string;
  eventDate: string; // ISO YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  capacity: number;
  activeHeldSeats: number;
  confirmedSeats: number;
  availableSeats: number;
  status: EventStatus;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface SeatHold {
  holdId: string;
  eventId: string;
  eventTitle?: string;
  eventDate?: string;
  eventVenue?: string;
  userId: string;
  seatCount: number;
  status: HoldStatus;
  createdAt: number;
  expiresAt: number;
  confirmedAt: number | null;
  cancelledAt: number | null;
}

export interface Booking {
  bookingId: string;
  eventId: string;
  eventTitle?: string;
  eventDate?: string;
  eventStartTime?: string;
  eventVenue?: string;
  eventCity?: string;
  userId: string;
  holdId: string;
  seatCount: number;
  status: BookingStatus;
  idempotencyKeyHash: string;
  createdAt: number;
  confirmedAt: number;
  cancelledAt: number | null;
  bookingReference: string;
}

export interface AuditLog {
  logId: string;
  action: string;
  actorId: string;
  actorRole: UserRole | 'system';
  resourceType: string;
  resourceId: string;
  timestamp: number;
  metadata: Record<string, unknown>;
}

export interface NotificationItem {
  notificationId: string;
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  createdAt: number;
}

export interface InventoryReconciliationRow {
  eventId: string;
  title: string;
  status: EventStatus;
  capacity: number;
  activeHeldSeats: number;
  confirmedSeats: number;
  storedAvailableSeats: number;
  calculatedAvailableSeats: number;
  reconciled: boolean;
  discrepancy: number;
  actualActiveHoldSeats?: number;
  actualConfirmedBookingSeats?: number;
}

export interface AdminDashboardData {
  metrics: {
    totalUsers: number;
    activeOrganizers: number;
    totalEvents: number;
    publishedEvents: number;
    totalCapacity: number;
    activeHeldSeats: number;
    confirmedSeats: number;
    availableSeats: number;
    expiredHoldsCount: number;
    cancelledBookingsCount: number;
    totalBookingsCount: number;
  };
  categoryDistribution: Array<{ category: string; count: number; seatsBooked: number }>;
  recentBookings: Booking[];
  recentEvents: SeaturaEvent[];
  recentUsers: UserProfile[];
  recentAuditLogs: AuditLog[];
  inventoryExceptions: InventoryReconciliationRow[];
}

export interface OrganizerDashboardData {
  metrics: {
    totalEvents: number;
    publishedEvents: number;
    totalCapacity: number;
    activeHeldSeats: number;
    confirmedSeats: number;
    availableSeats: number;
  };
  events: SeaturaEvent[];
  recentBookings: Booking[];
  activeHolds: SeatHold[];
}

