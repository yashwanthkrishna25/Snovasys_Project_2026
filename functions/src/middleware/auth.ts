import type { CallableRequest } from 'firebase-functions/v2/https';
import type { UserRole } from '../utils/constants';
import { fail } from '../utils/errors';
import { db } from '../utils/firebase';

export interface AuthenticatedContext {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  emailVerified: boolean;
}

export async function requireAuth(request: CallableRequest<unknown>): Promise<AuthenticatedContext> {
  if (!request.auth || !request.auth.uid) {
    fail('unauthenticated', 'Authentication is required to perform this action.');
  }

  const uid = request.auth.uid;
  const userSnap = await db.collection('users').doc(uid).get();
  const tokenRole = request.auth.token.role as UserRole | undefined;

  if (!userSnap.exists) {
    // Allow registerUserProfile to bootstrap, otherwise require profile or fall back cleanly
    const fallbackRole: UserRole = tokenRole === 'admin' || tokenRole === 'organizer' ? tokenRole : 'user';
    return {
      uid,
      email: (request.auth.token.email as string) || '',
      displayName: (request.auth.token.name as string) || 'Guest',
      role: fallbackRole,
      emailVerified: Boolean(request.auth.token.email_verified),
    };
  }

  const data = userSnap.data()!;
  if (data.status === 'suspended') {
    fail('permission-denied', 'Your account has been suspended. Please contact support.');
  }

  // Server-authoritative role resolution: custom claim takes precedence when set,
  // and admin requires trusted custom claim or server-stored role.
  const effectiveRole: UserRole =
    tokenRole === 'admin' || data.role === 'admin'
      ? tokenRole === 'admin'
        ? 'admin'
        : 'user'
      : tokenRole === 'organizer' || data.role === 'organizer'
        ? 'organizer'
        : 'user';

  return {
    uid,
    email: (data.email as string) || (request.auth.token.email as string) || '',
    displayName: (data.displayName as string) || 'Guest',
    role: effectiveRole,
    emailVerified: Boolean(request.auth.token.email_verified ?? data.emailVerified),
  };
}

export async function requireRole(
  request: CallableRequest<unknown>,
  allowedRoles: UserRole[]
): Promise<AuthenticatedContext> {
  const ctx = await requireAuth(request);
  if (!allowedRoles.includes(ctx.role)) {
    fail('permission-denied', 'You do not have permission to perform this action.');
  }
  return ctx;
}

