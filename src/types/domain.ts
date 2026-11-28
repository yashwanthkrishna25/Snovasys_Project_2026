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

export type EventStatus = 'draft' | 'published' | 'closed' | 'archived' | 'cancelled';
export type HoldStatus = 'active' | 'confirmed' | 'cancelled' | 'expired';
export type BookingStatus = 'confirmed' | 'cancelled';
export type PaymentMethod = 'upi_qr' | 'card' | 'netbanking' | 'wallet' | 'free';
export type PaymentStatus = 'paid' | 'refunded' | 'free';

export interface UserPreferences {
  defaultCity?: string;
  phone?: string;
  organizationBio?: string;
  emailNotifications?: boolean;
  holdReminders?: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  savedEventIds?: string[];
  preferences?: UserPreferences;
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
  pricePerSeat: number;
  currency: string;
  highlights?: string[];
  capacity: number;
  activeHeldSeats: number;
  confirmedSeats: number;
  availableSeats: number;
  heldSeatIds?: string[];
  confirmedSeatIds?: string[];
  bookingClosesAt?: number | null;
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
  selectedSeats?: string[];
  pricePerSeat?: number;
  totalAmount?: number;
  currency?: string;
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
  seatLabels?: string[];
  pricePerSeat?: number;
  totalAmount?: number;
  currency?: string;
  paymentId?: string;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  transactionRef?: string;
  status: BookingStatus;
  checkedInAt?: number | null;
  checkedInBy?: string | null;
  idempotencyKeyHash: string;
  createdAt: number;
  confirmedAt: number;
  cancelledAt: number | null;
  bookingReference: string;
}

export interface PaymentRecord {
  paymentId: string;
  bookingId: string;
  bookingReference: string;
  holdId: string;
  eventId: string;
  eventTitle: string;
  organizerId: string;
  userId: string;
  userEmail: string;
  seatCount: number;
  unitPrice: number;
  amount: number;
  currency: string;
  method: PaymentMethod;
  cardLast4?: string | null;
  upiId?: string | null;
  transactionRef: string;
  status: PaymentStatus;
  createdAt: number;
  refundedAt: number | null;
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
    totalRevenue: number;
    refundedRevenue: number;
    paymentsCount: number;
  };
  categoryDistribution: Array<{ category: string; count: number; seatsBooked: number }>;
  recentBookings: Booking[];
  recentEvents: SeaturaEvent[];
  recentUsers: UserProfile[];
  recentAuditLogs: AuditLog[];
  recentPayments: PaymentRecord[];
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
    grossRevenue: number;
    netRevenue: number;
    refundedAmount: number;
  };
  events: SeaturaEvent[];
  recentBookings: Booking[];
  activeHolds: SeatHold[];
  payments: PaymentRecord[];
}
