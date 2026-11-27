# SEATURA — System Architecture

## High-Level Topology

SEATURA separates presentation and live read subscriptions on the client from all authoritative state mutations in Firebase Cloud Functions:

```text
[React + Vite + R3F SPA]
   ├── Read-Only Real-Time Subscriptions (onSnapshot) ──> [Cloud Firestore]
   │      (Published events, own holds, own bookings, own notifications)
   ├── Firebase Auth SDK (Email/Password, Verification, Reset) ──> [Firebase Auth]
   └── HTTPS Callable RPCs ──> [Firebase Cloud Functions v2 (TypeScript)]
                                   ├── Auth & Role Middleware (custom claims + user status)
                                   ├── Inventory Transaction Engine (serializes on events/{eventId})
                                   ├── Scheduled Expiry Worker (every 1 minute)
                                   └── Audit Logs & Notifications
```

## Concurrency & Serialization Model

1. **Single Serialization Point:** Every seat-mutating operation (`createHold`, `confirmHold`, `cancelHold`, `cancelBooking`, `expireSingleHoldTx`, `updateEvent`, `reconcileEventInventory`) reads and updates `events/{eventId}` inside `db.runTransaction`.
2. **High-Contention Resilience:** Under 50–100 simultaneous requests targeting the same event document, Firestore optimistic concurrency aborts colliding transactions (`ABORTED`). `runSerializableTransaction` retries boundedly with exponential backoff and jitter so competing clients serialize cleanly without dropping valid capacity or overselling.
3. **Dual Hold Expiration:**
   - **Proactive:** `scheduledExpireStaleHolds` runs every minute to reclaim stale active holds in batches of 50.
   - **Lazy:** `createHold`, `getEventDetails`, `getLiveAvailability`, `getMyHolds`, `getAdminDashboard`, and `reconcileEventInventory` expire stale holds for the target event before returning availability or committing new holds.
4. **3D Visualization Boundary:** `EventArenaScene` renders a low-poly Three.js auditorium reflecting live `availableSeats`, `activeHeldSeats`, and `confirmedSeats` ratios. Seat reservation remains strictly quantity-based and backend-authoritative so the UI never fabricates unallocated seat numbers.

