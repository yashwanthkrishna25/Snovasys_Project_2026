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
import { callCloudFunction, firebaseAuth } from '@/services/firebase/config';
import type { UserPreferences, UserProfile } from '@/types/domain';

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
  preferences?: UserPreferences;
}): Promise<UserProfile> {
  const auth = requireFirebaseAuth();
  if (auth.currentUser) {
    const safeAuthPhoto =
      params.photoURL && !params.photoURL.startsWith('data:') ? params.photoURL : null;
    await updateProfile(auth.currentUser, {
      displayName: params.displayName,
      photoURL: safeAuthPhoto,
    });
  }
  const { profile } = await callCloudFunction<
    { displayName: string; photoURL?: string; preferences?: UserPreferences },
    { profile: UserProfile }
  >('updateUserProfile', params);
  return profile;
}

