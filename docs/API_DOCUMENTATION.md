# SEATURA — Cloud Functions API Reference

All endpoints are implemented as Firebase Cloud Functions v2 `onCall` handlers.

## Authentication & Profile
- `registerUserProfile({ displayName, photoURL? })` — Auth required. Creates default `role: "user"` profile; ignores any client-supplied role flags.
- `getUserProfile()` — Auth required. Returns authenticated user's profile.
- `updateUserProfile({ displayName, photoURL? })` — Auth required. Updates only `displayName` and `photoURL`.
- `assignOrganizerRole({ targetUid, role })` — **Admin only.** Sets Firebase Auth custom claim and Firestore `role` to `'user'` or `'organizer'`.
- `suspendUser({ targetUid, suspended })` — **Admin only.** Disables/enables Firebase Auth user and updates Firestore `status`.

## Events
- `createEvent(payload)` — **Organizer / Admin.** Initializes `activeHeldSeats = 0`, `confirmedSeats = 0`, `availableSeats = capacity`.
- `updateEvent({ eventId, ...updates })` — **Owner Organizer / Admin.** Transactionally verifies `newCapacity >= activeHeldSeats + confirmedSeats`.
- `publishEvent({ eventId, published })` — **Owner Organizer / Admin.** Toggles `'published'` / `'draft'`.
- `archiveEvent({ eventId })` — **Owner Organizer / Admin.** Marks event `'archived'`.
- `listEvents({ category? })` — Public. Lists published events ordered by `eventDate`.
- `getEventDetails({ eventId })` — Triggers lazy expiry cleanup and returns event document.
- `getLiveAvailability({ eventId })` — Triggers lazy expiry cleanup and returns live counters.

## Booking & Inventory Engine
- `createHold({ eventId, seatCount })` — Auth required. Validates integer `seatCount >= 1`, runs lazy expiry, atomically reserves 120s hold on `events/{eventId}`.
- `confirmHold({ holdId, idempotencyKey })` — Auth required. Verifies hold ownership, active status, and `now <= expiresAt`. Replays original booking on matching `idempotencyKey` + `requestFingerprint`; rejects key reuse on a different `holdId`.
- `cancelHold({ holdId })` — Auth required (owner only). Atomically cancels active hold and releases `seatCount` once.
- `cancelBooking({ bookingId, reason? })` — Auth required (owner or admin). Atomically cancels confirmed booking and releases `seatCount` once.
- `getMyBookings()` — Auth required. Returns caller's bookings.
- `getMyHolds()` — Auth required. Runs lazy expiry for stale holds and returns caller's holds.

## Scheduled & Maintenance
- `scheduledExpireStaleHolds` — Scheduled every 1 minute (`onSchedule('every 1 minutes')`).
- `expireStaleHolds({ eventId? })` — Callable lazy/batch expiry cleanup.
- `reconcileEventInventory({ eventId, applyFix })` — **Admin only.** Audits stored counters vs actual active holds and confirmed bookings, optionally repairing discrepancies transactionally.

## Dashboards, Audit & Notifications
- `getAdminDashboard()`, `getAdminUsers()`, `getAdminEvents()`, `getAdminBookings()`, `getAuditLogs()`, `getSystemSettings()`, `updateSystemSetting({ key, value })` — **Admin only.**
- `getOrganizerDashboard()` — **Organizer / Admin.** Returns owned events, metrics, bookings, and active holds.
- `createNotification({ userId, title, message, type })` — **Admin only.**
- `markNotificationRead({ notificationId })` — **Owner only.**

