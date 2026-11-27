# SEATURA — Production Deployment Guide

## Prerequisites

1. **Firebase Project:** Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. **Billing Plan Note (Important):**
   - Firebase Hosting and Cloud Firestore have free Spark-tier quotas, **however Cloud Functions v2 (Cloud Run / Artifact Registry) and Cloud Scheduler (`scheduledExpireStaleHolds`) require the Blaze (pay-as-you-go) billing plan** in Firebase.
   - Without Blaze enabled, Cloud Functions deployment will be rejected by GCP/Firebase CLI. Lazy expiry (`expireStaleHolds` triggered on event/availability/hold reads) continues to protect correctness even during local emulation, while production scheduled background cleanup relies on Cloud Scheduler under Blaze.
3. **Authentication Providers:** Enable **Email/Password** (and optionally **Google**) in Firebase Console → Authentication → Sign-in method.
4. **Cloud Firestore:** Create the Firestore database in production mode in your chosen region.

## Deployment Steps

1. **Configure `.env`:**
   Copy `.env.example` to `.env`, set `VITE_USE_FIREBASE_EMULATORS=false`, and populate your Firebase Web App credentials (`VITE_FIREBASE_*`).
2. **Select Firebase Project:**
   ```bash
   firebase use <your-firebase-project-id>
   ```
3. **Deploy Firestore Security Rules & Composite Indexes:**
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```
4. **Build & Deploy Cloud Functions:**
   ```bash
   cd functions && npm run build && cd ..
   firebase deploy --only functions
   ```
5. **Provision Initial Admin User (Server-Side Only):**
   Set custom claim `{ role: "admin" }` and `users/{uid}.role = "admin"` via Firebase Admin SDK using a local service account script (never commit service account keys).
6. **Build & Deploy Frontend Hosting:**
   ```bash
   npm run build
   firebase deploy --only hosting
   ```
7. **Post-Deployment Verification:**
   - Open the public Hosting URL in an incognito window.
   - Register a user, verify Firestore profile creation (`role: "user"`).
   - Sign in as an organizer, create & publish a test event.
   - Hold seats, observe the 120s countdown, test idempotent confirmation and cancellation, and verify `/admin/inventory` reconciliation reports `Balanced`.

