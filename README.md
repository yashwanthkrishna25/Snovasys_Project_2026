# Snovasys_Project_2026

# SEATURA — Every Seat. Every Moment.

**SEATURA** is a production-quality, concurrency-safe event discovery and seat reservation platform built for the **Snovasys Fresher Hiring Challenge 2026**. It pairs an editorial 3D React/Three.js frontend with a transactional Firebase Cloud Functions & Cloud Firestore booking engine engineered to prevent overselling under concurrent load.

---

## Core Engineering Guarantees

| Guarantee | Implementation |
| --- | --- |
| **G1 — Zero Overselling** | All hold creation, confirmation, expiration, and cancellation operations execute inside serialized Firestore transactions (`runSerializableTransaction`) anchored on the shared `events/{eventId}` inventory document. |
| **G2 — Automatic Hold Expiration** | Holds default to a **120-second** server-assigned TTL (`expiresAt`). Both a 1-minute scheduled Cloud Function (`scheduledExpireStaleHolds`) and lazy pre-read expiry cleanup (`expireStaleHolds`) release expired holds atomically without double-release. |
| **G3 — Idempotent Confirmation** | Clients persist a per-hold UUID idempotency key across retries. The backend hashes the key (`sha256`), derives a deterministic document ID in `idempotencyKeys`, validates `requestFingerprint`, and commits booking + hold confirmation + inventory update + idempotency record in a single atomic transaction. |
| **G4 — Server-Side Ownership** | Every sensitive mutation verifies `request.auth.uid`, user suspension state, and custom claims (`admin`, `organizer`, `user`) inside Cloud Functions, backed by restrictive Firestore Security Rules. |
| **G5 — Exact Inventory Reconciliation** | Every successful transaction preserves `availableSeats === capacity - activeHeldSeats - confirmedSeats`. Admins have a live Inventory Reconciliation dashboard and server-side audit/repair utility (`reconcileEventInventory`). |

---

## Technology Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, React Router, Framer Motion, React Hook Form, Zod
- **3D Visualization:** Three.js, `@react-three/fiber`, `@react-three/drei` (with WebGL/reduced-motion/low-power fallback)
- **Icons:** Reusable `SeaturaIcon` component supporting Lordicon Lottie JSON payloads with graceful SVG fallbacks
- **Backend:** Firebase Cloud Functions v2 (TypeScript), Firebase Admin SDK
- **Database & Auth:** Cloud Firestore (strict Security Rules & composite indexes), Firebase Authentication
- **Testing:** Vitest, React Testing Library, `@firebase/rules-unit-testing`, Firebase Emulator Suite

---

## Project Structure

```text
src/
  components/
    auth/         # ProtectedRoute
    branding/     # SeaturaLogo & SeaturaLoader SVGs
    dashboard/    # DashboardShell
    events/       # EventCard
    icons/        # SeaturaIcon (Lordicon + SVG fallback)
    layout/       # Navbar, Footer, AppLayout
    three/        # EventArenaScene (R3F 3D auditorium + fallback)
    ui/           # StatusBadge, CountdownTimer, Skeletons, EmptyState
  contexts/       # AuthContext
  pages/
    public/       # Home, Events, EventDetail, About, Contact, Privacy, Terms, AccessDenied
    auth/         # Login, Register, ForgotPassword
    user/         # Dashboard, MyHolds, MyBookings, CheckoutHold, BookingDetail, Profile
    organizer/    # Studio Dashboard, MyEvents, Create/Edit Event, Bookings, Analytics
    admin/        # Overview, Users, Events, Bookings, Inventory Reconciliation, Audit Logs, Settings
  schemas/        # Zod validation schemas
  services/       # Firebase config, Auth, Events, Booking, Idempotency key persistence
  styles/         # Design tokens CSS & Tailwind entrypoint
  types/          # Domain TypeScript types
functions/
  src/
    auth/         # registerUserProfile, updateUserProfile, assignOrganizerRole, suspendUser
    events/       # createEvent, updateEvent, publishEvent, archiveEvent, listEvents, getEventDetails, getLiveAvailability
    booking/      # createHold, confirmHold, cancelHold, cancelBooking, getMyBookings, getMyHolds
    inventory/    # Transactional booking & reconciliation engine
    scheduled/    # scheduledExpireStaleHolds, expireStaleHolds, reconcileEventInventory
    admin/        # Admin & Organizer dashboards, users, bookings, auditLogs, notifications, settings
    middleware/   # Server-side auth & custom-claim role enforcement
    utils/        # Crypto hashing, audit logging, errors, Firebase Admin singleton
firebase/
  firestore.rules
  firestore.indexes.json
tests/
  unit/           # Schema validation, idempotency key persistence, UI countdown
  security/       # Firestore Security Rules suite
  concurrency/    # 100-user contention, 50-user limited drop, expiry race, idempotency & RBAC tests
docs/
  ARCHITECTURE.md
  DATABASE_SCHEMA.md
  API_DOCUMENTATION.md
  SECURITY.md
  DEPLOYMENT.md
  TESTING.md
```

---

## Local Setup & Development

1. **Install dependencies:**
   ```bash
   npm install
   cd functions && npm install && npm run build && cd ..
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   For local Emulator Suite development, keep `VITE_USE_FIREBASE_EMULATORS=true`.

3. **Start Firebase Emulators (Auth, Firestore, Functions):**
   ```bash
   npm run emulators:start
   ```

4. **Start the Vite dev server (in a second terminal):**
   ```bash
   npm run dev
   ```

---

## Running Automated Tests

- **Unit tests:**
  ```bash
  npm run test:unit
  ```
- **Full Emulator Integration, Security Rules & Concurrency Suite:**
  ```bash
  npm run test:emulators
  ```

---

## Documentation

- [Architecture Guide](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Cloud Functions API](docs/API_DOCUMENTATION.md)
- [Security Architecture](docs/SECURITY.md)
- [Testing & Verification](docs/TESTING.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [AI Development Log (`PROMPTS.md`)](PROMPTS.md)

