export const HOLD_TTL_MS = 120_000; // 2 minutes
export const MAX_SEATS_PER_HOLD = 500;
export const EXPIRY_BATCH_SIZE = 50;

export const EVENT_CATEGORIES = [
  'Music',
  'Technology',
  'Education',
  'Business',
  'Sports',
  'Workshops',
  'Art and Culture',
  'Entertainment',
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];
export type UserRole = 'user' | 'organizer' | 'admin';
export type EventStatus = 'draft' | 'published' | 'archived' | 'cancelled';
export type HoldStatus = 'active' | 'confirmed' | 'cancelled' | 'expired';
export type BookingStatus = 'confirmed' | 'cancelled';

