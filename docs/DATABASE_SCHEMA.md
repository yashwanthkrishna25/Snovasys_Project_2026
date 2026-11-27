# SEATURA — Firestore Database Schema

All timestamps are stored as UTC epoch milliseconds (`number`) assigned by the server.

## 1. `users/{uid}`
- `uid: string`
- `displayName: string`
- `email: string`
- `photoURL: string | null`
- `role: 'user' | 'organizer' | 'admin'` *(server-managed)*
- `status: 'active' | 'suspended'` *(server-managed)*
- `emailVerified: boolean`
- `createdAt: number`
- `updatedAt: number`

## 2. `events/{eventId}`
- `eventId: string`
- `title: string`
- `slug: string`
- `description: string`
- `category: EventCategory`
- `coverImage: string`
- `gallery: string[]`
- `organizerId: string`
- `organizerName: string`
- `venue: string`
- `city: string`
- `country: string`
- `eventDate: string` (`YYYY-MM-DD`)
- `startTime: string` (`HH:mm`)
- `endTime: string` (`HH:mm`)
- `capacity: number` *(server-managed)*
- `activeHeldSeats: number` *(server-managed)*
- `confirmedSeats: number` *(server-managed)*
- `availableSeats: number` *(always `capacity - activeHeldSeats - confirmedSeats`)*
- `status: 'draft' | 'published' | 'archived' | 'cancelled'`
- `createdAt: number`
- `updatedAt: number`

## 3. `holds/{holdId}`
- `holdId: string`
- `eventId: string`
- `eventTitle: string`
- `eventDate: string`
- `eventVenue: string`
- `userId: string`
- `seatCount: number`
- `status: 'active' | 'confirmed' | 'cancelled' | 'expired'`
- `createdAt: number`
- `expiresAt: number` (`createdAt + 120000`)
- `confirmedAt: number | null`
- `cancelledAt: number | null`

## 4. `bookings/{bookingId}`
- `bookingId: string`
- `eventId: string`
- `eventTitle: string`
- `eventDate: string`
- `eventStartTime: string`
- `eventVenue: string`
- `eventCity: string`
- `userId: string`
- `holdId: string`
- `seatCount: number`
- `status: 'confirmed' | 'cancelled'`
- `idempotencyKeyHash: string`
- `createdAt: number`
- `confirmedAt: number`
- `cancelledAt: number | null`
- `bookingReference: string` (`SEA-XXXX-XXXXXX`)

## 5. `idempotencyKeys/{sha256(userId:keyHash)}`
- `idempotencyDocumentId: string`
- `userId: string`
- `keyHash: string`
- `requestFingerprint: string` (`sha256("confirmHold:" + userId + ":" + holdId)`)
- `bookingId: string`
- `result: Booking`
- `createdAt: number`

## 6. `auditLogs/{logId}`
- `logId: string`
- `action: string`
- `actorId: string`
- `actorRole: 'user' | 'organizer' | 'admin' | 'system'`
- `resourceType: string`
- `resourceId: string`
- `timestamp: number`
- `metadata: Record<string, unknown>`

## 7. `notifications/{notificationId}`
- `notificationId: string`
- `userId: string`
- `title: string`
- `message: string`
- `type: 'info' | 'success' | 'warning' | 'error'`
- `read: boolean`
- `createdAt: number`

## 8. `systemSettings/{key}`
- `key: string`
- `value: string | number | boolean`
- `updatedAt: number`

