import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { callCloudFunction, firebaseAuth, isGoogleAuthEnabled } from '@/services/firebase/config';
import type { UserProfile } from '@/types/domain';

function requireFirebaseAuth() {
  if (!firebaseAuth) {
    throw new Error('Firebase Authentication is not configured.');
  }
  return firebaseAuth;
}

export async function registerWithEmail(params: {
  displayName: string;
  email: string;
  password: string;
}): Promise<UserProfile> {
  const auth = requireFirebaseAuth();
  const cred = await createUserWithEmailAndPassword(auth, params.email, params.password);
  await updateProfile(cred.user, { displayName: params.displayName });

  // Send verification email (best-effort in emulator mode)
  await sendEmailVerification(cred.user).catch(() => undefined);

  const { profile } = await callCloudFunction<
    { displayName: string; photoURL?: string | null },
    { profile: UserProfile }
  >('registerUserProfile', {
    displayName: params.displayName,
    photoURL: cred.user.photoURL,
  });

  // Refresh ID token so custom claims are reflected immediately
  await cred.user.getIdToken(true);
  return profile;
}

export async function loginWithEmail(email: string, password: string): Promise<void> {
  const auth = requireFirebaseAuth();
  const cred = await signInWithEmailAndPassword(auth, email, password);
  await cred.user.getIdToken(true);
}

export async function loginWithGoogle(): Promise<UserProfile> {
  if (!isGoogleAuthEnabled) {
    throw new Error('Google sign-in is not enabled in this environment.');
  }
  const auth = requireFirebaseAuth();
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  const { profile } = await callCloudFunction<
    { displayName: string; photoURL?: string | null },
    { profile: UserProfile }
  >('registerUserProfile', {
    displayName: cred.user.displayName || 'SEATURA Member',
    photoURL: cred.user.photoURL,
  });
  await cred.user.getIdToken(true);
  return profile;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const auth = requireFirebaseAuth();
  await sendPasswordResetEmail(auth, email);
}

export async function resendVerificationEmail(): Promise<void> {
  const auth = requireFirebaseAuth();
  if (!auth.currentUser) throw new Error('You must be signed in.');
  await sendEmailVerification(auth.currentUser);
}

export async function logoutUser(): Promise<void> {
  const auth = requireFirebaseAuth();
  await signOut(auth);
}

export async function fetchUserProfile(): Promise<UserProfile> {
  const { profile } = await callCloudFunction<undefined, { profile: UserProfile }>(
    'getUserProfile'
  );
  return profile;
}

export async function updateUserProfileApi(params: {
  displayName: string;
  photoURL?: string;
}): Promise<UserProfile> {
  const auth = requireFirebaseAuth();
  if (auth.currentUser) {
    await updateProfile(auth.currentUser, {
      displayName: params.displayName,
      photoURL: params.photoURL || null,
    });
  }
  const { profile } = await callCloudFunction<
    { displayName: string; photoURL?: string },
    { profile: UserProfile }
  >('updateUserProfile', params);
  return profile;
}

