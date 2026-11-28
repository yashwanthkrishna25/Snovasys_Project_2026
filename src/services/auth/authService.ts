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

export function formatAuthError(err: unknown, fallback = 'Authentication failed.'): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : '';

  if (code.includes('auth/user-not-found') || msg.includes('auth/user-not-found')) {
    return 'No account found with this email. Please create an account first or use one of the demo accounts below.';
  }
  if (
    code.includes('auth/invalid-credential') ||
    code.includes('auth/wrong-password') ||
    msg.includes('auth/invalid-credential') ||
    msg.includes('auth/wrong-password')
  ) {
    return 'Incorrect email or password, or this account has not been registered yet.';
  }
  if (code.includes('auth/email-already-in-use') || msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code.includes('auth/weak-password') || msg.includes('auth/weak-password')) {
    return 'Password is too weak. Use at least 8 characters with uppercase, lowercase, and a number.';
  }
  if (code.includes('auth/popup-closed-by-user') || msg.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before finishing. Please try again.';
  }
  if (code.includes('auth/popup-blocked') || msg.includes('auth/popup-blocked')) {
    return 'Popup was blocked by your browser. Please allow popups for this site and retry.';
  }
  if (
    code.includes('auth/operation-not-allowed') ||
    msg.includes('auth/operation-not-allowed')
  ) {
    return 'This sign-in method is disabled in Firebase Console. Enable Email/Password and Google in Firebase Authentication.';
  }
  if (
    code.includes('auth/network-request-failed') ||
    msg.includes('auth/network-request-failed')
  ) {
    return 'Unable to reach Firebase Authentication. Check your network or verify local emulators are running.';
  }
  if (code.includes('auth/too-many-requests') || msg.includes('auth/too-many-requests')) {
    return 'Too many failed attempts. Please wait a minute before trying again.';
  }
  return msg || fallback;
}

export async function registerWithEmail(params: {
  displayName: string;
  email: string;
  password: string;
  requestedRole?: 'user' | 'organizer';
}): Promise<UserProfile> {
  const auth = requireFirebaseAuth();
  const targetRole = params.requestedRole === 'organizer' ? 'organizer' : 'user';
  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem('seatura_pending_role', targetRole);
  }
  const cred = await createUserWithEmailAndPassword(auth, params.email, params.password);
  await updateProfile(cred.user, { displayName: params.displayName });

  // Send verification email (best-effort in emulator mode)
  await sendEmailVerification(cred.user).catch(() => undefined);

  const { profile } = await callCloudFunction<
    { displayName: string; photoURL?: string | null; requestedRole?: 'user' | 'organizer' },
    { profile: UserProfile }
  >('registerUserProfile', {
    displayName: params.displayName,
    photoURL: cred.user.photoURL,
    requestedRole: targetRole,
  });

  if (typeof window !== 'undefined') {
    window.sessionStorage.removeItem('seatura_pending_role');
  }

  // Refresh ID token so custom claims are reflected immediately
  await cred.user.getIdToken(true);
  return profile;
}

export async function loginWithEmail(email: string, password: string): Promise<void> {
  const auth = requireFirebaseAuth();
  const cred = await signInWithEmailAndPassword(auth, email, password);
  await cred.user.getIdToken(true);
}

export async function loginWithGoogle(
  requestedRole: 'user' | 'organizer' = 'user'
): Promise<UserProfile> {
  const auth = requireFirebaseAuth();
  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem('seatura_pending_role', requestedRole);
  }
  const provider = new GoogleAuthProvider();
  // Always display the Google account chooser so users can pick/switch accounts
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const { profile } = await callCloudFunction<
    { displayName: string; photoURL?: string | null; requestedRole?: 'user' | 'organizer' },
    { profile: UserProfile }
  >('registerUserProfile', {
    displayName: cred.user.displayName || 'SEATURA Member',
    photoURL: cred.user.photoURL,
    requestedRole,
  });
  if (typeof window !== 'undefined') {
    window.sessionStorage.removeItem('seatura_pending_role');
  }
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

