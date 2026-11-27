# SEATURA — Security Architecture

## Defense-in-Depth Layers

1. **Zero Client Write Authority on Critical Collections:**
   `firebase/firestore.rules` denies all direct client writes (`create`, `update`, `delete`) to `events`, `holds`, `bookings`, `idempotencyKeys`, `auditLogs`, `notifications`, and `systemSettings`.
2. **Role & Privilege Escalation Prevention:**
   - `registerUserProfile` unconditionally assigns `role: "user"` and ignores any role/admin properties in client payloads.
   - `users/{uid}` Firestore update rules allow updating only `['displayName', 'photoURL', 'updatedAt']` while locking `uid`, `role`, and `status`.
   - `admin` privileges require a trusted Firebase Auth custom claim (`request.auth.token.role === 'admin'`), provisioned solely via Firebase Admin SDK outside client-callable registration flows.
3. **IDOR Protection:**
   - Firestore Security Rules restrict `holds/{holdId}`, `bookings/{bookingId}`, and `notifications/{notificationId}` reads to `resource.data.userId == request.auth.uid || isAdmin()`.
   - Cloud Functions (`confirmHold`, `cancelHold`, `cancelBooking`, `markNotificationRead`) explicitly compare `resource.userId === ctx.uid` on the server.
   - Organizers can only edit, publish, or archive events where `event.organizerId === ctx.uid` (unless caller is `admin`).
4. **Replay & Duplicate Booking Prevention:**
   - `confirmHold` derives `idempotencyDocumentId = sha256(uid + ":" + sha256(idempotencyKey))` and binds it to `requestFingerprint = sha256("confirmHold:" + uid + ":" + holdId)`.
5. **Credential Hygiene:**
   - Only public Firebase web SDK config keys (`VITE_FIREBASE_*`) are exposed in the frontend bundle. Service account JSON files are gitignored and never bundled.

