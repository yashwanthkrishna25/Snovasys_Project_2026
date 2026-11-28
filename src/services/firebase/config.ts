import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from 'firebase/functions';

const useEmulators = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    (useEmulators ? 'demo-seatura-emulator-key' : ''),
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    (useEmulators ? 'seatura-demo.firebaseapp.com' : ''),
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID ||
    (useEmulators ? 'seatura-demo' : ''),
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    (useEmulators ? 'seatura-demo.appspot.com' : ''),
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    (useEmulators ? '1234567890' : ''),
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    (useEmulators ? '1:1234567890:web:seatura' : ''),
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let functionsInstance: Functions | null = null;
let emulatorsConnected = false;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(app);
  if (typeof window !== 'undefined') {
    setPersistence(authInstance, browserLocalPersistence).catch(() => undefined);
  }
  dbInstance = getFirestore(app);
  functionsInstance = getFunctions(app);

  if (useEmulators && !emulatorsConnected && typeof window !== 'undefined') {
    connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(dbInstance, '127.0.0.1', 8080);
    connectFunctionsEmulator(functionsInstance, '127.0.0.1', 5001);
    emulatorsConnected = true;
  }
}

export const firebaseAuth = authInstance;
export const firestoreDb = dbInstance;
export const firebaseFunctions = functionsInstance;
export const isGoogleAuthEnabled = import.meta.env.VITE_ENABLE_GOOGLE_AUTH === 'true';
export const isEmulatorMode = useEmulators;

const useVercelApiTransport =
  !useEmulators && import.meta.env.VITE_API_TRANSPORT !== 'firebase';

export async function callCloudFunction<TReq, TRes>(name: string, payload?: TReq): Promise<TRes> {
  if (useVercelApiTransport) {
    const idToken = authInstance?.currentUser
      ? await authInstance.currentUser.getIdToken()
      : null;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const res = await fetch(`/api/rpc/${encodeURIComponent(name)}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ data: payload ?? {} }),
    });

    const json = (await res.json().catch(() => ({}))) as {
      result?: TRes;
      error?: { code?: string; message?: string };
    };

    if (!res.ok || json.error) {
      const err = new Error(json.error?.message || `Request failed (${res.status})`) as Error & {
        code?: string;
      };
      err.code = json.error?.code || 'internal';
      throw err;
    }

    return json.result as TRes;
  }

  if (!functionsInstance) {
    throw new Error(
      'Firebase is not configured. Add VITE_FIREBASE_* variables to .env or enable VITE_USE_FIREBASE_EMULATORS=true.'
    );
  }
  const fn = httpsCallable<TReq | undefined, TRes>(functionsInstance, name);
  const res = await fn(payload);
  return res.data;
}

