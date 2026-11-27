/**
 * One-time server-side script to promote a registered Firebase Auth user to SEATURA Admin.
 *
 * Usage:
 *   node scripts/bootstrapAdmin.mjs <SERVICE_ACCOUNT_JSON_PATH> <USER_UID>
 */
import fs from 'node:fs';
import path from 'node:path';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const [, , keyPath, uid] = process.argv;

if (!keyPath || !uid) {
  console.error('Usage: node scripts/bootstrapAdmin.mjs <path-to-serviceAccountKey.json> <uid>');
  process.exit(1);
}

const resolved = path.resolve(keyPath);
const serviceAccount = JSON.parse(fs.readFileSync(resolved, 'utf8'));

initializeApp({ credential: cert(serviceAccount) });

const auth = getAuth();
const db = getFirestore();

await auth.setCustomUserClaims(uid, { role: 'admin' });
await db.collection('users').doc(uid).set(
  {
    role: 'admin',
    updatedAt: Date.now(),
  },
  { merge: true }
);

console.log(`Successfully granted admin custom claim and Firestore role to UID: ${uid}`);

