import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';

const app = getApps().length > 0 ? getApp() : initializeApp();

export const db = getFirestore(app);
export const auth = getAuth(app);
export { FieldValue, Timestamp };

