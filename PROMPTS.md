# PROMPTS.md — Genuine AI-Assisted Development Log

This document records the real AI-assisted engineering iterations for **SEATURA — Every Seat. Every Moment.** (Snovasys Fresher Hiring Challenge 2026), including actual defects uncovered during TypeScript builds, unit tests, and Firebase Emulator Suite execution, manual fixes applied, and verification results.

> **Repository note:** All commits below link directly to [`yashwanthkrishna25/Snovasys_Project_2026`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026).

---

## Entry 1 — Foundation, Brand Identity & Lordicon SVG Fallback System

- **Date:** 2026-11-27
- **Prompt used:**
  > Build the SEATURA design system using the 60/30/10 Stone (`#D9D3C9`), Moss Black (`#222A22`), and Coral Pink (`#FF5C7A`) palette, Playfair Display + Inter typography, original SVG logo matching the tilted ticket + 3 vertical seats emblem, and a reusable `SeaturaIcon` component supporting Lordicon Lottie JSON assets with `prefers-reduced-motion` and SVG fallbacks.
- **What the AI generated:**
  - `src/styles/tokens.css`, `src/styles/index.css`, `tailwind.config.js`, `public/favicon.svg`, `src/components/branding/SeaturaLogo.tsx`, and `src/components/icons/SeaturaIcon.tsx`.
- **What was wrong or incomplete:**
  - `SeaturaIcon.tsx` initially had a static top-level `import lottie from 'lottie-web'`. When `vitest` ran unit tests in `jsdom`, `lottie-web` eagerly called `HTMLCanvasElement.prototype.getContext('2d')` at module evaluation time and crashed the test runner (`TypeError: Cannot set properties of null (setting 'fillStyle')`), while also adding `lottie-web` and a Vite `eval` warning to the initial bundle even when no Lottie JSON files were bundled.
- **What was changed manually:**
  - Replaced the static import in `src/components/icons/SeaturaIcon.tsx` with a lazy dynamic `import('lottie-web')` inside `useEffect`, triggered only when a local licensed Lordicon JSON payload is present and `prefers-reduced-motion` is false.
- **How the correction was tested:**
  - Ran `npm run test:unit` (`vitest run tests/unit`) -> `4 passed (4)` in `tests/unit/inventoryAndSchemas.test.ts`.
  - Ran `npm run build` (`tsc -b && vite build`) -> succeeded with 0 TypeScript errors.
- **Commit reference:** [`b78fe64`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/b78fe64) / [`ee1003e`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/ee1003e) (`feat: branding, 3D auditorium, public discovery, auth, and role dashboards`)

---

## Entry 2 — Cloud Functions TypeScript Compilation & Scheduled Expiry Worker

- **Date:** 2026-11-27
- **Prompt used:**
  > Implement modular Firebase Cloud Functions v2 in `functions/src/` for auth/profile management, event CRUD with capacity safeguards, transactional booking engine, scheduled 1-minute stale hold expiration (`scheduledExpireStaleHolds`), callable `expireStaleHolds`, and inventory reconciliation.
- **What the AI generated:**
  - Modular handlers across `functions/src/auth/`, `functions/src/events/`, `functions/src/booking/`, `functions/src/inventory/`, `functions/src/scheduled/`, `functions/src/admin/`, and `functions/src/middleware/`.
- **What was wrong or incomplete:**
  - Running `cd functions && npm run build` (`tsc`) failed in `functions/src/scheduled/expiryWorker.ts` with `TS2395`, `TS2440`, and `TS7022`: importing `expireStaleHolds` from `../inventory/inventoryService` collided with exporting `export const expireStaleHolds = onCall(...)` in the same file.
- **What was changed manually:**
  - Aliased the service import to `expireStaleHolds as expireStaleHoldsBatch` in `functions/src/scheduled/expiryWorker.ts` and updated both `scheduledExpireStaleHolds` and the callable `expireStaleHolds` handler to invoke `expireStaleHoldsBatch`.
- **How the correction was tested:**
  - Re-ran `cd functions && npm run build` -> exited with code `0` and generated `functions/lib/`.
  - Verified live callable loading in Firebase Functions Emulator (`31` Cloud Functions initialized cleanly).
- **Commit reference:** [`8ec0377`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/8ec0377) (`feat: backend Cloud Functions, Firestore rules, and inventory engine`)

---

## Entry 3 — Database-Level Concurrency & Preventing Overselling Under 100-User Contention

- **Date:** 2026-11-27
- **Prompt used:**
  > Guarantee G1 (no overselling) and G5 (exact inventory equation) using `events/{eventId}` as the Firestore transaction serialization point. Test with 100 concurrent users competing for `capacity = 1` and 50 concurrent users competing for `capacity = 15` against the Firebase Emulator Suite.
- **What the AI generated:**
  - `createHoldTx` and `runSerializableTransaction` in `functions/src/inventory/inventoryService.ts`, plus `tests/concurrency/bookingEngine.emulator.test.ts`.
- **What was wrong or incomplete:**
  - First, in the initial emulator test run, creating 100 `FirebaseApp` client instances and firing 100 `registerUserProfile` HTTP calls simultaneously against the local Windows Functions Emulator caused Node child-process heap exhaustion (`FATAL ERROR: Zone Allocation failed - process out of memory`).
  - Second, when 100 simultaneous `createHoldTx` transactions hit the Firestore Emulator (`cloud-firestore-emulator-v1.22.0.jar`), `firestore-debug.log` revealed `DatastoreException: Transaction lock timeout` in `ReactiveLockManager.acquireLocks`. Because `runSerializableTransaction` was configured with `maxAttempts: 10` inside `db.runTransaction` multiplied by `maxOuterRetries = 10` (up to 100 attempts per losing contender), the 100-way burst amplified lock waits and exceeded the 180s/300s test timeout.
- **What was changed manually:**
  - Updated `functions/src/utils/errors.ts` (`isContentionError`) to explicitly recognize `'lock timeout'` errors as retryable contention.
  - Tuned `runSerializableTransaction` in `functions/src/inventory/inventoryService.ts` to `db.runTransaction(fn, { maxAttempts: 3 })` with `maxOuterRetries = 4` and jittered exponential backoff (`40 * 1.8^attempt + random(0..120)ms`), eliminating retry amplification while preserving strict transaction serialization on `events/{eventId}`.
  - Updated `tests/concurrency/bookingEngine.emulator.test.ts` to provision the 100 independent test users via Admin SDK (`adminAuth.createUser` + `users/{uid}`), run 2-way and 4-way simultaneous HTTP Cloud Function races (`Test 6`), and run 100-way (`capacity = 1`) and 50-way (`capacity = 15`) `createHoldTx` bursts directly against the Firestore Emulator (`Test 7`).
- **How the correction was tested:**
  - Executed `npm run test:emulators` (`firebase emulators:exec --project seatura-demo --only auth,firestore,functions "vitest run tests/concurrency tests/integration tests/security"`):
    - `Test 6`: 2-way final seat HTTP race -> exactly `1` winner; 4-way HTTP race (`capacity = 2`) -> exactly `2` winners, reconciled.
    - `Test 7`: 100-user burst (`capacity = 1`) -> exactly `1` winner, `activeHeldSeats = 1`, `availableSeats = 0`; 50-user burst (`capacity = 15`, requesting 1–3 seats) -> `activeHeldSeats <= 15` and `reconciled === true`.
- **Commit reference:** [`12c5120`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/12c5120) (`test: add unit, security rules, and emulator concurrency test suites`)

---

## Entry 4 — Idempotent Hold Confirmation, Ownership Authorization & Expiration Races

- **Date:** 2026-11-27
- **Prompt used:**
  > Implement G2 (automatic hold expiration & expiry vs confirmation race), G3 (idempotent confirmation with deterministic `idempotencyKeys` document ID and request fingerprinting), and G4 (server-side ownership & cancellation protections).
- **What the AI generated:**
  - `confirmHoldTx`, `cancelHoldTx`, `cancelBookingTx`, and `expireSingleHoldTx` in `functions/src/inventory/inventoryService.ts`, plus `src/services/booking/idempotency.ts` and `firebase/firestore.rules`.
- **What was wrong or incomplete:**
  - Initially, if `confirmHoldTx` encountered an expired hold (`Date.now() > hold.expiresAt`), it rejected confirmation without immediately releasing the stale `activeHeldSeats`, relying on a subsequent scheduled run or lazy read. Also, `@firebase/rules-unit-testing@^3.0.4` conflicted with `firebase@^11.0.2` during `npm install` (`ERESOLVE`), and `firebase-tools` v15.34.0 rejected JDK 17 (`Error: firebase-tools no longer supports Java version before 21`).
- **What was changed manually:**
  - Updated `confirmHoldTx` to catch detected expired holds and immediately invoke `expireSingleHoldTx(holdId)` so seats return atomically without waiting for the next poll.
  - Upgraded `@firebase/rules-unit-testing` to `^4.0.1` (matching `firebase: ^11.0.0`), added `src/vite-env.d.ts` and `firebase-admin` devDependency for emulator tests, and installed Eclipse Temurin JDK `21.0.13.1+2` for emulator execution.
- **How the correction was tested:**
  - Ran `npm run test:emulators`:
    - `tests/security/firestoreRules.test.ts`: `5 passed (5)` (public vs draft reads, blocked direct client writes, IDOR protection, blocked role elevation, admin audit read).
    - `tests/concurrency/bookingEngine.emulator.test.ts`: `5 passed (5)` covering idempotent replay, mismatched `holdId` rejection with same key, cross-user hold/booking confirm/cancel rejection, double-cancellation prevention, organizer isolation, and simultaneous expiration vs confirmation race yielding exact reconciled inventory.
- **Commit reference:** [`12c5120`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/12c5120) (`test: add unit, security rules, and emulator concurrency test suites`)

---

## Entry 5 — Frontend Production Build & TypeScript Strictness Verification

- **Date:** 2026-11-27
- **Prompt used:**
  > Verify the complete React + Vite + TypeScript + Three.js application compiles cleanly with strict TypeScript checking, code-split lazy routes, and zero production build errors.
- **What the AI generated:**
  - Complete public, auth, user, organizer, and admin pages in `src/pages/` and `EventArenaScene.tsx` 3D auditorium.
- **What was wrong or incomplete:**
  - Before clean dependency repair and `src/vite-env.d.ts`, `tsc -b` reported `ImportMeta.env` missing types and missing type declarations in a partially interrupted `node_modules` directory.
- **What was changed manually:**
  - Added `src/vite-env.d.ts` (`/// <reference types="vite/client" />`), performed a clean `node_modules` reinstall, and verified code-split chunk generation in `vite.config.ts`.
- **How the correction was tested:**
  - Executed `npm run build` (`tsc -b && vite build`) -> exited with code `0`, building `dist/index.html` and route/vendor chunks cleanly.
- **Commit reference:** [`47235a7`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/47235a7) (`docs: add architecture, schema, API, security, testing, deployment, and PROMPTS.md`)

---

## Entry 6 — Checkout QR/Card Payments, Photo Upload, Location Search & Groq AI Security

- **Date:** 2026-11-28
- **Prompt used:**
  > Add temporary QR code / Card / NetBanking checkout tied atomically to hold confirmation and refunds, local cover photo upload, city/location search (e.g. Hyderabad), password visibility toggle + Google auth on Login/Register, full Organizer & Admin payment/settings views, and a role-aware Groq AI chatbot.
- **What the AI generated:**
  - `QrCodeBox.tsx`, `SeaturaChatbot.tsx`, `compressImageFileToDataUrl` in `src/utils/imageUpload.ts`, `payments` ledger writes inside `confirmHoldTx` / `cancelBookingTx`, `chatAssistant` backend RPC, and Vercel `/api/rpc/[fn].ts` adapter.
- **What was wrong or incomplete:**
  - Initial `CountdownTimer` implementation could fire `onExpired` repeatedly after reaching zero if `onExpired` was passed as an inline arrow function, and creating separate Vercel API files for all 30 RPCs would have exceeded Vercel Hobby's 12-serverless-function limit. Also, client-provided Groq API keys must never be prefixed with `VITE_` or committed to `.env.example`.
- **What was changed manually:**
  - Refactored `CountdownTimer` to clear its interval at zero and guard `onExpired` with a `firedForExpiryRef` single-shot check.
  - Consolidated all 30 backend RPCs behind one dynamic Vercel Serverless endpoint (`api/rpc/[fn].ts`) plus one cron handler (`api/cron/expire-holds.ts`), keeping `GROQ_API_KEY` and `FIREBASE_SERVICE_ACCOUNT_JSON` strictly server-side.
- **How the correction was tested:**
  - Verified `CountdownTimer` single-shot expiry (`onExpired` called once), `EventCard` pricing/availability, and `SeaturaLogo` unique gradient IDs via `npm run test:unit`, plus full production build and emulator integration/security suites.
- **Commit reference:** [`5d86bfa`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/5d86bfa) (`feat: add QR checkout payments, photo upload, location search, and role-aware Groq AI`)

---

## Entry 7 — Dark/Light Theme, 2-Role Self-Registration Guard & Gate Ticket Check-In

- **Date:** 2026-11-28
- **Prompt used:**
  > Add complete Dark & Light mode support across all pages, allow Google account selection on Login, allow choosing between Attendee (`user`) and Event Organizer (`organizer`) at Signup while blocking admin self-assignment, and add Organizer gate check-in verification, saved events, CSV exports, and Admin bulk reconciliation & broadcast notifications.
- **What the AI generated:**
  - `ThemeContext.tsx`, `exportCsv.ts`, `SavedEventsPage`, `verifyTicketCheckIn`, `broadcastNotification`, `reconcileAllEvents`, `toggleSavedEvent`, and updated `EventCard` (`useAuth()` heart toggle).
- **What was wrong or incomplete:**
  - Adding `useAuth()` inside `EventCard.tsx` initially broke the existing unit test in `tests/unit/pagesAndFlows.test.tsx` unless `EventCard` was wrapped in `<AuthProvider>`, and `registerUserProfile` had to ensure `requestedRole` strictly validates `z.enum(['user', 'organizer'])` and only applies on initial document creation so existing users signing in with Google cannot overwrite their role.
- **What was changed manually:**
  - Restricted `requestedRole` in `registerUserProfile` (`api/_lib/rpcDispatcher.ts` and `functions/src/auth/authHandlers.ts`) to `z.enum(['user', 'organizer'])` on new account creation only, updated `EventCard` unit test wrapper with `<AuthProvider>`, and added emulator assertions proving `requestedRole: 'admin'` is rejected and `verifyTicketCheckIn` enforces organizer ownership and idempotency.
- **How the correction was tested:**
  - Ran `cd functions && npm run build`, `tsc --noEmit` on `api/`, `npm run build`, `npm run test:unit` (all passing), and `npm run test:emulators` (all passing).
- **Commit reference:** [`eb08036`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/eb08036) (`feat: add dark/light theme, 2-role signup, gate check-in, saved events, and advanced dashboards`)

---

## Entry 8 — Interactive 3D Seat Selection & Locking, Auto-Close Deadlines & Distinct Role Workspaces

- **Date:** 2026-11-28
- **Prompt used:**
  > Enable clicking individual seats directly inside the 3D auditorium view with atomic server-side seat locking so locked/paid seats cannot be chosen by other users, fix the black-to-pink favor heart icon with session persistence, add scheduled booking close dates (`bookingClosesAt`), and make Attendee, Organizer, and Admin dashboards distinct, animated, and responsive across all screen sizes.
- **What the AI generated:**
  - `src/utils/seatLayout.ts`, `src/utils/savedEventsSession.ts`, interactive `AuditoriumModel` + `InteractiveSeatMapFallback` in `EventArenaScene.tsx`, `selectedSeats` transactional locking + `bookingClosesAt` auto-close checks in `inventoryService.ts` / `eventHandlers.ts` / `rpcDispatcher.ts`, `AdminLiveMonitorPage`, `AdminEventFormPage`, and responsive drawer navigation in `DashboardShell.tsx`.
- **What was wrong or incomplete:**
  - Inspecting user preview screenshots revealed two issues: (1) `EventArenaScene.tsx` excluded WebGL when `hardwareConcurrency <= 2`, causing devices to fall back to the static block preview, and (2) linking `/organizer/events/create` inside the Admin UI caused Admin users to see the Organizer header badge when creating events. Adding `.card-editorial .border-stone-200` CSS rules also initially triggered a Tailwind circular `@apply` build error in `src/styles/index.css`.
- **What was changed manually:**
  - Removed the `hardwareConcurrency` WebGL block in `EventArenaScene.tsx`, gave Admin dedicated `/admin/events/create`, `/admin/events/:eventId/edit`, and `/admin/live` routes in `App.tsx`, and replaced class-name CSS overrides in `src/styles/index.css` with attribute selectors (`[class~='...']`).
- **How the correction was tested:**
  - Verified builds (`functions`, `api`, frontend), `npm run test:unit`, and `npm run test:emulators` including 3D seat conflict locks and auto-closing deadline assertions.
- **Commit reference:** [`cb1aa6d`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/cb1aa6d) (`feat: interactive 3D seat selection/locking, auto-close deadlines, black-to-pink favor persistence, and distinct responsive role dashboards`)

---

## Entry 9 — 2D/3D Dual Seat Map With Sightlines, 3D Role Telemetry Dashboards & 1-Click Status Toggles

- **Date:** 2026-11-28
- **Prompt used:**
  > Add both 2D Seat Map and 3D Auditorium View selection across every event (with zoom, Best Seats auto-pick, and seat view metrics), add animated 3D telemetry widgets inside all three role dashboards, make Published/Closed status pills 1-click toggles with color feedback, persist one-time login directly to the Home page, and enrich multi-role demo data.
- **What the AI generated:**
  - Upgraded `InteractiveSeatMap2D` + `AuditoriumModel` in `EventArenaScene.tsx`, `RoleDashboard3DWidget.tsx` integrated across Attendee, Organizer, and Admin dashboards, 1-click color-changing status pills in `OrganizerEventsPage` & `AdminEventsPage` & `AdminUsersPage`, explicit `browserLocalPersistence` + direct Home navigation for returning sessions, and 10 multi-city events across 5 accounts in `scripts/seedEmulatorData.mjs`.
- **What was wrong or incomplete:**
  - Admins opening an older `/organizer/*` tab after RBAC separation hit an abrupt Access Denied page instead of being seamlessly routed to `/admin/dashboard`.
- **What was changed manually:**
  - Updated `ProtectedRoute.tsx` so signed-in admins or organizers navigating across workspace prefixes redirect directly to their authoritative workspace dashboard, and seeded `10` events with named `confirmedSeatIds` (`A1, A2, B6, B7`, etc.).
- **How the correction was tested:**
  - Built `functions/`, type-checked `api/`, built frontend (`tsc -b && vite build`), ran `npm run test:unit`, ran `npm run test:emulators`, and verified the running seeded live preview at `http://localhost:5173`.
- **Commit reference:** [`c9e8494`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/c9e8494) (`feat: 2D/3D theater switcher, 1-click publish/close toggles, persisted auto-home login & 10-event multi-role seed`)

---

## Entry 10 — Solaris-Style Animated 3D Isometric Role Dashboards & Architectural Hero Showcase

- **Date:** 2026-11-28
- **Prompt used:**
  > Replace the Landing Hero `"Tap any green seat to reserve"` 2D matrix fallback with a 3D live visual stage showcase, and upgrade all three role Overview dashboards (`Attendee`, `Organizer`, `Admin`), `OrganizerAnalyticsPage`, and `AdminLiveMonitorPage` ("Live Telemetry Monitor") to rich animated 3D isometric bento telemetry dashboards.
- **What the AI generated:**
  - `src/components/three/SolarisDashboardVisual.tsx` (Solaris-inspired multi-card animated isometric bento suite with isometric arena SVG + flowing dashed telemetry paths, 4 HUD corner badges, coral highlight KPI card, radial gauge, SVG wave momentum chart, beveled 3D vertical pillar bars, and live activity stream).
  - `Hero3DArchitecturalFallback` in `src/components/three/EventArenaScene.tsx` + `{ failIfMajorPerformanceCaveat: false }` WebGL initialization so `HomePage` always presents a rich architectural 3D live stage preview while `/events/:eventId` keeps full interactive 2D/3D seat picking.
  - Integrated live telemetry feeds into `UserDashboardPage`, `OrganizerDashboardPage`, `OrganizerAnalyticsPage`, `AdminDashboardPage`, and `AdminLiveMonitorPage`.
- **What was wrong or incomplete:**
  - `SolarisDashboardVisual.tsx` initially hit a TypeScript error (`TS2322`) on Framer Motion's `pathLength` SVG prop type under the project's strict React 19 / Framer Motion typings.
- **What was changed manually:**
  - Switched the animated wave stroke reveal to `strokeDasharray` / `strokeDashoffset` + `opacity` animation, and added automated render verification in `tests/unit/pagesAndFlows.test.tsx`.
- **How the correction was tested:**
  - Verified full TypeScript + Vite build (`npm run build`), unit suite (`npm run test:unit`), and live Vite + Firebase emulator endpoints.
- **Commit reference:** [`05c6cec`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/05c6cec) (`feat: Solaris animated 3D isometric dashboards and architectural hero showcase`)

---

## Entry 11 — 3D Cinema & Concert Hall (`Seat` POV & `Hall` Panorama) & Role Dashboard Telemetry Upgrades

- **Date:** 2026-11-28
- **Prompt used:**
  > Replace the standard auditorium view across Landing Hero and Event Detail pages with an interactive 3D Hall featuring `[Seat]` first-person POV and `[Hall]` panorama toggles (with seat switcher pills, pointer drag look-around, `[Face the screen]`, `[Preview stage]`, fullscreen toggle, and `Your Seat Sightline` telemetry), and upgrade all three role Overview dashboards with an embedded 3D Hall / Seat Flow viewer and quick-action command strips.
- **What the AI generated:**
  - `CinemaAuditoriumHallModel` (WebGL) + `CinemaHall3DExperience` (universal CSS-3D perspective engine) + `CameraRig` in `src/components/three/EventArenaScene.tsx`, set as the default view on `EventDetailPage` (`defaultView="3d"`) and `HomePage` Hero.
  - Upgraded `SolarisDashboardVisual.tsx` hero canvas with an atmospheric 3D Auditorium Hall + toggleable `3D Hall | Seat Flow` tabs, plus enhanced role command headers and KPI summaries in `UserDashboardPage`, `OrganizerDashboardPage`, and `AdminDashboardPage`.
- **What was wrong or incomplete:**
  - Initial `UserPages.tsx` edit referenced `Sparkles` badge icon after an earlier cleanup had trimmed that icon import, and `pagesAndFlows.test.tsx` still expected the previous `3D Venue Engine Live` label.
- **What was changed manually:**
  - Restored `Sparkles` import in `UserPages.tsx` and updated `tests/unit/pagesAndFlows.test.tsx` to assert `3D Stage Experience`.
- **How the correction was tested:**
  - Built frontend (`tsc -b && vite build`), executed `npm run test:unit`, and verified live Vite (`http://localhost:5173`) + seeded Firebase emulators.
- **Commit reference:** [`6a00080`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/6a00080) (`feat: 3D Cinema & Concert Hall Seat/Hall POV viewer and upgraded role dashboards`)

---

## Entry 12 — Role-Wide Embedded 3D Hall Inspectors, Lazy WebGL Splitting & Route Prefetching

- **Date:** 2026-11-28
- **Prompt used:**
  > Embed the interactive 3D Auditorium Hall & First-Person Seat View card directly across all three role dashboards (`Attendee`, `Organizer`, `Admin`), preserve seat-level atomic locks (`seatIds` held & confirmed across competing users), lazy-split heavy Three.js chunks and add route hover prefetching for fast navigation across every page.
- **What the AI generated:**
  - `src/components/three/ThreeHallCanvas.tsx` (lazy-loaded on demand via `Orbit 3D`) so `EventArenaScene.tsx` mounts instantaneously (`< 2ms` CinemaHall3DExperience) without blocking page opens on 833KB Three.js bundle parsing.
  - `src/utils/routePrefetch.ts` wired into `Navbar.tsx`, `DashboardShell.tsx`, and `EventCard.tsx`.
  - Embedded interactive 3D Auditorium Hall & First-Person Seat View inspectors inside `UserDashboardPage`, `OrganizerDashboardPage`, and `AdminDashboardPage`, and prioritized open upcoming events (`heroShowcaseEvent`) on `HomePage.tsx`.
- **What was wrong or incomplete:**
  - Duplicate state line check in `UserPages.tsx` triggered by matching `getCombinedSavedIds` pattern across two user pages.
- **What was changed manually:**
  - Verified and deduplicated unused state declarations in `UserPages.tsx`, ran full production build, Vitest unit suite, and verified emulator-backed seat hold/confirm locking.
- **How the correction was tested:**
  - Built frontend (`npm run build`), executed `npm run test:unit`, verified seat lock/confirm isolation on running Firebase Emulators, and confirmed live `http://localhost:5173`.
- **Commit reference:** [`b88f77d`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/b88f77d) (`feat: 3D Hall & Seat POV in all role dashboards, lazy Three.js & route prefetching`)

---

## Entry 13 — Mobile Responsive Polish, Unified Role Navigation, Starter Production Catalog & Index-Free Queries

- **Date:** 2026-11-28
- **Prompt used:**
  > Fix mobile responsiveness and horizontal text/button clipping on small screens, unify the top mobile menu across public routes and role dashboards so switching sections never shows mismatched menus, fix blank dark-mode date picker visibility on EventsPage, auto-populate starter showcase events when production Firestore is empty, eliminate composite-index query crashes on Vercel deployments, verify everything, and update GitHub.
- **What the AI generated:**
  - Strict `overflow-x: hidden` + `min-w-0` grid bounds in `src/styles/index.css`, `AppLayout.tsx`, `HomePage.tsx`, and responsive 14-seat hall rows (`overflow-x-auto`) in `EventArenaScene.tsx`.
  - Shared `src/utils/roleNav.ts` powering both `Navbar.tsx` (signed-in mobile role navigation drawer + auto-close on route change) and `DashboardShell.tsx` (`Home` / `Browse Events` shortcuts, `pb-24` bottom safe clearance, clean title wrapping).
  - Visible mobile label + native dark `color-scheme` on `EventsPage.tsx` date filter, plus `ensureStarterCatalogOnce()` in `api/_lib/rpcDispatcher.ts` + `subscribePublishedEvents` RPC fallback in `eventService.ts` + removal of composite-indexed `where + orderBy` calls across `rpcDispatcher.ts`, `inventoryService.ts`, and `bookingService.ts`.
- **What was wrong or incomplete:**
  - Initial `api/` serverless and client queries relied on `.where(...).orderBy(...)` composite indexes that throw `FAILED_PRECONDITION` on fresh Firebase projects before indexes are deployed.
- **What was changed manually:**
  - Replaced composite-indexed queries with equality/in queries sorted safely in memory and verified production TypeScript build + Vitest unit suite.
- **How the correction was tested:**
  - Verified full TypeScript + Vite build (`npm run build`), `npm run lint`, and `npm run test:unit` before pushing to GitHub `main`.
- **Commit reference:** [`2532dd6`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/2532dd6) (`fix: mobile layout alignment, unified role menus, index-free queries & auto-seeded starter events`)

---

## Entry 14 — Fix Vercel Serverless ESM Module Resolution (`FUNCTION_INVOCATION_FAILED` / HTTP 500)

- **Date:** 2026-11-28
- **Prompt used:**
  > Fix Vercel live backend `Request failed (500)` (`FUNCTION_INVOCATION_FAILED`) affecting account registration, event seeding, and SEATURA AI chatbot.
- **What the AI generated:**
  - Explicit `.js` relative ESM import extensions across `api/rpc/[fn].ts`, `api/cron/expire-holds.ts`, `api/_lib/inventoryService.ts`, and `api/_lib/rpcDispatcher.ts` required under root `"type": "module"`, named `node:crypto` imports, `api/tsconfig.json` (`NodeNext`), and defensive `FIREBASE_SERVICE_ACCOUNT_JSON` parsing in `api/_lib/firebaseAdmin.ts`.
  - Updated starter catalog categories to match `EVENT_CATEGORIES` strictly and ensured `runGroqAssistant` triggers `ensureStarterCatalogOnce()` if events are empty.
- **What was wrong or incomplete:**
  - Extensionless relative imports inside `api/` resolved under bundler locally but failed at runtime in Vercel's native Node ESM loader (`ERR_MODULE_NOT_FOUND`).
- **What was changed manually:**
  - Verified `npx tsc -p api/tsconfig.json --noEmit`, `npm run build`, and `npm run test:unit` all pass with exit code `0`.
- **How the correction was tested:**
  - Ran `NodeNext` TypeScript type-check across all `api/**/*.ts` serverless handlers plus frontend build and Vitest unit tests.
- **Commit reference:** [`c61ba09`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/c61ba09) (`fix: Vercel Node ESM .js imports, NodeNext tsconfig & resilient Firebase Admin init`)

---

## Entry 15 — Groq Chat Model Auto-Fallback, Organizer Signup Race Fix, Admin `Yash` Login & Mobile 2D Seat Alignment

- **Date:** 2026-11-28
- **Prompt used:**
  > Fix Groq chatbot `404` error, restore `2D Seat Map` as default on event detail while keeping `3D Hall & Seat POV` switch, fix mobile horizontal clipping across all grids/2D seat maps/dashboards, cache initial event loading for faster page opens, fix Organizer account registration defaulting to `user` role, and set admin username `Yash` (`yash@1234`).
- **What the AI generated:**
  - Resilient Groq completion cascade (`openai/gpt-oss-20b`, `qwen/qwen3.8-27b`, `llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, plus `/openai/v1/models` dynamic fallback) and warm catalog cache in `api/_lib/rpcDispatcher.ts` and `functions/src/admin/adminHandlers.ts`.
  - Organizer registration pending-role synchronization across `authService.ts`, `AuthContext.tsx`, and `registerUserProfile` 120s promotion guard so signing up as Organizer reliably assigns `organizer` custom claims and opens `/organizer/dashboard`.
  - Admin account bootstrap `ensureAdminYashAccount` (`yash@seatura.admin` / displayName `Yash`) with `Yash` username alias on `LoginPage` (`AuthPages.tsx` + `validation.ts` + `seedEmulatorData.mjs`).
  - Default `defaultView="2d"` on `EventDetailPage.tsx`, responsive `h-4 w-4` mobile seat tiles inside `InteractiveSeatMap2D` (`EventArenaScene.tsx`), `min-w-0` grid bounds across dashboards, and `sessionStorage` catalog cache in `eventService.ts`.
- **What was wrong or incomplete:**
  - Earlier `Groq` calls hardcoded `llama-3.3-70b-versatile`, returning `404` on Groq keys provisioned with `openai/gpt-oss-20b`, and `onAuthStateChanged` inside `AuthContext` created a default `user` doc before `RegisterPage`'s `registerUserProfile('organizer')` completed.
- **What was changed manually:**
  - Verified live Groq completion (`HTTP 200`), built `functions/` + checked `api/tsconfig.json`, built frontend, and ran `npm run test:unit`.
- **How the correction was tested:**
  - Verified `npx tsc -p api/tsconfig.json --noEmit`, `functions` TypeScript build, frontend production build (`npm run build`), and Vitest unit suite (`npm run test:unit`).
- **Commit reference:** [`dd75e58`](https://github.com/yashwanthkrishna25/Snovasys_Project_2026/commit/dd75e58) (`fix: Groq model cascade, organizer signup race, Yash admin login, default 2D seat map & mobile layout`)




