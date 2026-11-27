# SEATURA — Testing & Verification Guide

## Test Suites

### 1. Unit Tests (`tests/unit/inventoryAndSchemas.test.ts`)
- Positive integer seat quantity validation (rejects `0`, negatives, decimals, `NaN`, `null`, overflow).
- Event creation schema validation (rejects non-positive/decimal capacities).
- Client idempotency key persistence across retries until terminal clearance.
- `CountdownTimer` expired-hold UI state rendering.

### 2. Firestore Security Rules Tests (`tests/security/firestoreRules.test.ts`)
- Executed via `@firebase/rules-unit-testing` against the Firestore Emulator (`127.0.0.1:8080`).
- Verifies public published read vs draft isolation, blocked direct client writes to inventory/bookings/holds, IDOR read protection, blocked self-promotion to admin/organizer, and admin read access.

### 3. Concurrency, Idempotency, Expiration & RBAC Suite (`tests/concurrency/bookingEngine.emulator.test.ts`)
- Executed against live Firebase Auth, Firestore, and Cloud Functions emulators.
- Covers all 22+ challenge scenarios including:
  - **100 concurrent users** competing for a single seat (`capacity = 1`) -> exactly 1 succeeds.
  - **50 concurrent users** competing for limited inventory (`capacity = 15`) -> total held/confirmed never exceeds 15.
  - **Idempotent confirmation** + retry replay + key reuse with different `holdId` rejection.
  - **Hold expiration** + simultaneous expiration vs confirmation race.
  - **Ownership & double-cancel** protections.
  - **Inventory reconciliation** verification (`availableSeats === capacity - activeHeldSeats - confirmedSeats`).

## Commands

```bash
# Run unit tests only
npm run test:unit

# Run full emulator integration, security & concurrency tests
npm run test:emulators
```

