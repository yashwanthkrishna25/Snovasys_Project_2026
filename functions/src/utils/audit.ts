import { db } from './firebase';
import type { UserRole } from './constants';

export async function writeAuditLog(params: {
  action: string;
  actorId: string;
  actorRole: UserRole | 'system';
  resourceType: string;
  resourceId: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const logRef = db.collection('auditLogs').doc();
  await logRef.set({
    logId: logRef.id,
    action: params.action,
    actorId: params.actorId,
    actorRole: params.actorRole,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    timestamp: Date.now(),
    metadata: params.metadata ?? {},
  });
}

export async function createUserNotification(params: {
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}): Promise<void> {
  const ref = db.collection('notifications').doc();
  await ref.set({
    notificationId: ref.id,
    userId: params.userId,
    title: params.title,
    message: params.message,
    type: params.type,
    read: false,
    createdAt: Date.now(),
  });
}

