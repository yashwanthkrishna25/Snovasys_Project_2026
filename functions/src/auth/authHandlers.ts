import { onCall } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { writeAuditLog } from '../utils/audit';
import { fail } from '../utils/errors';
import { auth, db } from '../utils/firebase';

const registerProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  photoURL: z.string().trim().nullable().optional(),
  // Allow only 'user' or 'organizer' on self-registration — never 'admin'
  requestedRole: z.enum(['user', 'organizer']).optional().default('user'),
});

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  photoURL: z.string().trim().or(z.literal('')).nullable().optional(),
  preferences: z
    .object({
      defaultCity: z.string().trim().max(60).optional(),
      phone: z.string().trim().max(24).optional(),
      organizationBio: z.string().trim().max(400).optional(),
      emailNotifications: z.boolean().optional(),
      holdReminders: z.boolean().optional(),
    })
    .optional(),
});

const assignRoleSchema = z.object({
  targetUid: z.string().min(1),
  role: z.enum(['user', 'organizer']),
});

const suspendUserSchema = z.object({
  targetUid: z.string().min(1),
  suspended: z.boolean(),
});

export const registerUserProfile = onCall(async (request) => {
  if (!request.auth || !request.auth.uid) {
    fail('unauthenticated', 'Authentication required.');
  }

  const parsed = registerProfileSchema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid profile payload.');
  }

  const uid = request.auth.uid;
  const userRef = db.collection('users').doc(uid);
  const existing = await userRef.get();
  const now = Date.now();

  if (existing.exists) {
    const data = existing.data()!;
    return { profile: data };
  }

  const assignedRole = parsed.data.requestedRole === 'organizer' ? 'organizer' : 'user';
  const profile = {
    uid,
    displayName: parsed.data.displayName,
    email: (request.auth.token.email as string) || '',
    photoURL: parsed.data.photoURL ?? null,
    role: assignedRole,
    status: 'active',
    emailVerified: Boolean(request.auth.token.email_verified),
    savedEventIds: [],
    createdAt: now,
    updatedAt: now,
  };

  await userRef.set(profile);

  const existingClaims = (await auth.getUser(uid)).customClaims ?? {};
  if (!existingClaims.role) {
    await auth.setCustomUserClaims(uid, { ...existingClaims, role: assignedRole });
  }

  await writeAuditLog({
    action: 'USER_REGISTERED',
    actorId: uid,
    actorRole: assignedRole,
    resourceType: 'user',
    resourceId: uid,
    metadata: { email: profile.email, role: assignedRole },
  });

  return { profile };
});

export const toggleSavedEvent = onCall(async (request) => {
  const ctx = await requireAuth(request);
  const eventId = typeof request.data?.eventId === 'string' ? request.data.eventId : '';
  if (!eventId) fail('invalid-argument', 'eventId is required.');

  const userRef = db.collection('users').doc(ctx.uid);
  const snap = await userRef.get();
  const currentSaved = Array.isArray(snap.data()?.savedEventIds)
    ? (snap.data()?.savedEventIds as string[])
    : [];
  const exists = currentSaved.includes(eventId);
  const nextSaved = exists
    ? currentSaved.filter((id) => id !== eventId)
    : [...currentSaved, eventId];
  await userRef.update({ savedEventIds: nextSaved, updatedAt: Date.now() });
  return { savedEventIds: nextSaved, saved: !exists };
});

export const getUserProfile = onCall(async (request) => {
  const ctx = await requireAuth(request);
  const snap = await db.collection('users').doc(ctx.uid).get();
  if (!snap.exists) {
    fail('not-found', 'User profile not found.');
  }
  return { profile: snap.data() };
});

export const updateUserProfile = onCall(async (request) => {
  const ctx = await requireAuth(request);
  const parsed = updateProfileSchema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid profile update payload.');
  }

  const now = Date.now();
  const updates: Record<string, unknown> = {
    displayName: parsed.data.displayName,
    photoURL: parsed.data.photoURL ? parsed.data.photoURL : null,
    updatedAt: now,
  };
  if (parsed.data.preferences) {
    updates.preferences = parsed.data.preferences;
  }

  await db.collection('users').doc(ctx.uid).update(updates);
  const updated = (await db.collection('users').doc(ctx.uid).get()).data();
  return { profile: updated };
});

export const assignOrganizerRole = onCall(async (request) => {
  const adminCtx = await requireRole(request, ['admin']);
  const parsed = assignRoleSchema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid role assignment payload.');
  }

  const { targetUid, role } = parsed.data;
  const userRef = db.collection('users').doc(targetUid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    fail('not-found', 'Target user not found.');
  }

  if (userSnap.data()?.role === 'admin') {
    fail('failed-precondition', 'Cannot modify an administrator role via this endpoint.');
  }

  const userRecord = await auth.getUser(targetUid);
  await auth.setCustomUserClaims(targetUid, {
    ...(userRecord.customClaims ?? {}),
    role,
  });

  await userRef.update({
    role,
    updatedAt: Date.now(),
  });

  await writeAuditLog({
    action: role === 'organizer' ? 'ASSIGN_ORGANIZER_ROLE' : 'REVOKE_ORGANIZER_ROLE',
    actorId: adminCtx.uid,
    actorRole: 'admin',
    resourceType: 'user',
    resourceId: targetUid,
    metadata: { newRole: role },
  });

  return { uid: targetUid, role };
});

export const suspendUser = onCall(async (request) => {
  const adminCtx = await requireRole(request, ['admin']);
  const parsed = suspendUserSchema.safeParse(request.data ?? {});
  if (!parsed.success) {
    fail('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid suspend payload.');
  }

  const { targetUid, suspended } = parsed.data;
  if (targetUid === adminCtx.uid) {
    fail('failed-precondition', 'Administrators cannot suspend their own account.');
  }

  const userRef = db.collection('users').doc(targetUid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    fail('not-found', 'Target user not found.');
  }

  const status = suspended ? 'suspended' : 'active';
  await auth.updateUser(targetUid, { disabled: suspended });
  await userRef.update({ status, updatedAt: Date.now() });

  await writeAuditLog({
    action: suspended ? 'SUSPEND_USER' : 'REACTIVATE_USER',
    actorId: adminCtx.uid,
    actorRole: 'admin',
    resourceType: 'user',
    resourceId: targetUid,
    metadata: { status },
  });

  return { uid: targetUid, status };
});

