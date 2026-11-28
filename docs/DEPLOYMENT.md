# SEATURA — Production Deployment Guide

SEATURA supports two production deployment topologies:
1. **Free Tier (Vercel Frontend + Vercel Serverless `/api` + Free Firebase Spark Auth & Firestore)** — **$0 / no billing card required**
2. **Firebase Native (Firebase Hosting + Firebase Cloud Functions v2 + Cloud Scheduler)** — requires Firebase **Blaze** billing plan

---

## Option A: 100% Free Deployment (Vercel + Firebase Spark)

### 1. Firebase Console Setup (Free Spark Plan)
1. Open your Firebase project (`seatura-event-booking`) in the [Firebase Console](https://console.firebase.google.com/).
2. **Authentication:** Go to **Build → Authentication → Sign-in method** and enable **Email/Password**.
3. **Firestore Database:** Go to **Build → Firestore Database → Create database** in Production mode.
4. **Deploy Free Firestore Rules & Composite Indexes:**
   ```bash
   firebase login --reauth
   firebase use seatura-event-booking
   firebase deploy --only firestore:rules,firestore:indexes
   ```
   *(Deploying Firestore rules and indexes is free on the Spark plan.)*
5. **Generate a Firebase Service Account Key (for Vercel Server API):**
   - Go to **Project Settings → Service accounts → Generate new private key** and download the JSON file locally (do **not** commit it to Git).

### 2. Deploy to Vercel (Free Hobby Plan)
1. Push your repository to GitHub (keep it private if required by challenge rules).
2. Import the repository in [Vercel](https://vercel.com/new).
3. Add these **Environment Variables** in Vercel Project Settings:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_USE_FIREBASE_EMULATORS=false`
   - `VITE_API_TRANSPORT=vercel`
   - `VITE_ENABLE_GOOGLE_AUTH=true` *(enable Google in Firebase Console → Authentication → Sign-in method if using Google sign-in)*
   - `FIREBASE_SERVICE_ACCOUNT_JSON` → paste the single-line JSON contents of your downloaded Service Account key *(server-only; do NOT prefix with `VITE_`)*.
   - `GROQ_API_KEY` → paste your Groq API key (`gsk_...`) *(server-only; do NOT prefix with `VITE_` so it stays strictly private on the backend)*.
4. Click **Deploy**. Vercel builds `dist/` and deploys `api/rpc/[fn].ts` + `api/cron/expire-holds.ts` (only 2 Serverless Functions, well within Vercel Hobby's 12-function limit).
5. **Authorize Vercel Domain in Firebase Auth:**
   - Copy your deployed Vercel URL (e.g. `https://seatura-event-booking.vercel.app`).
   - Add that hostname in **Firebase Console → Authentication → Settings → Authorized domains**.

### 3. Provision Initial Admin Account
1. Register your account on `/register` on the live Vercel site.
2. Copy your **UID** from **Firebase Console → Authentication → Users**.
3. Run the server-side bootstrap script locally:
   ```bash
   node scripts/bootstrapAdmin.mjs C:\path\to\serviceAccountKey.json YOUR_UID
   ```
4. Delete the local `serviceAccountKey.json` file, then log out and log back in on the live site.

---

## Option B: Firebase Native Deployment (Requires Firebase Blaze Plan)

If you upgrade to Firebase **Blaze**:
1. Set `VITE_API_TRANSPORT=firebase` and `VITE_USE_FIREBASE_EMULATORS=false` in `.env`.
2. Deploy everything to Firebase:
   ```bash
   cd functions && npm run build && cd ..
   firebase deploy --only firestore:rules,firestore:indexes,functions,hosting
   ```
3. Scheduled 1-minute hold cleanup (`scheduledExpireStaleHolds`) runs automatically via Cloud Scheduler under Blaze.
