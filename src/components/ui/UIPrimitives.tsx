import React, { useEffect, useRef, useState } from 'react';
import { SeaturaIcon, type SeaturaIconName } from '@/components/icons/SeaturaIcon';
import { cn } from '@/utils/cn';

export const StatusBadge: React.FC<{
  status: string;
  className?: string;
}> = ({ status, className }) => {
  const normalized = status.toLowerCase();
  const styleMap: Record<string, string> = {
    published: 'bg-status-success/15 text-status-success border-status-success/30',
    confirmed: 'bg-status-success/15 text-status-success border-status-success/30',
    closed: 'bg-status-error/15 text-status-error border-status-error/30',
    active: 'bg-coral-100 text-coral-700 border-coral-200 dark:bg-coral/20 dark:text-coral-200 dark:border-coral/30',
    draft: 'bg-stone-200 text-stone-600 border-stone-300 dark:bg-moss-800 dark:text-stone-300 dark:border-moss-700',
    pending: 'bg-status-warning/15 text-status-warning border-status-warning/30',
    expired: 'bg-stone-200 text-stone-600 border-stone-300 dark:bg-moss-800 dark:text-stone-400 dark:border-moss-700',
    cancelled: 'bg-status-error/15 text-status-error border-status-error/30',
    suspended: 'bg-status-error/15 text-status-error border-status-error/30',
    archived: 'bg-moss/10 text-moss border-moss/20 dark:bg-moss-800 dark:text-stone-300 dark:border-moss-700',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize',
        styleMap[normalized] ?? 'bg-stone-100 text-moss border-stone-200 dark:bg-moss-800 dark:text-stone-200 dark:border-moss-700',
        className
      )}
    >
      {status}
    </span>
  );
};

export const SkeletonCard: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('card-editorial overflow-hidden p-4 animate-pulse', className)}>
    <div className="h-44 w-full rounded-xl bg-stone-200 dark:bg-moss-800" />
    <div className="mt-4 h-5 w-3/4 rounded bg-stone-200 dark:bg-moss-800" />
    <div className="mt-2 h-4 w-1/2 rounded bg-stone-200 dark:bg-moss-800" />
    <div className="mt-4 flex justify-between">
      <div className="h-4 w-24 rounded bg-stone-200 dark:bg-moss-800" />
      <div className="h-8 w-24 rounded-full bg-stone-200 dark:bg-moss-800" />
    </div>
  </div>
);

export const EmptyState: React.FC<{
  icon?: SeaturaIconName;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon = 'ticket', title, description, action }) => (
  <div className="card-editorial flex flex-col items-center justify-center px-6 py-14 text-center">
    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-stone-100 text-coral dark:bg-moss-900">
      <SeaturaIcon name={icon} size={28} trigger="mount" />
    </div>
    <h3 className="font-serif text-xl font-semibold text-moss dark:text-stone-100">{title}</h3>
    <p className="mt-2 max-w-md text-sm text-stone-600 dark:text-stone-400">{description}</p>
    {action && <div className="mt-6">{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-status-error/30 bg-status-error/10 px-4 py-3 text-sm text-status-error"
  >
    <div className="flex items-center gap-2.5">
      <SeaturaIcon name="error" size={18} />
      <span>{message}</span>
    </div>
    {onRetry && (
      <button type="button" onClick={onRetry} className="font-medium underline hover:no-underline">
        Retry
      </button>
    )}
  </div>
);

export const CountdownTimer: React.FC<{
  expiresAt: number;
  onExpired?: () => void;
}> = ({ expiresAt, onExpired }) => {
  const [remainingMs, setRemainingMs] = useState(() => Math.max(0, expiresAt - Date.now()));
  const onExpiredRef = useRef(onExpired);
  const firedForExpiryRef = useRef<number | null>(null);

  useEffect(() => {
    onExpiredRef.current = onExpired;
  }, [onExpired]);

  useEffect(() => {
    let timer: number | undefined;

    const tick = () => {
      const next = Math.max(0, expiresAt - Date.now());
      setRemainingMs(next);
      if (next === 0) {
        if (timer !== undefined) {
          window.clearInterval(timer);
          timer = undefined;
        }
        if (firedForExpiryRef.current !== expiresAt) {
          firedForExpiryRef.current = expiresAt;
          onExpiredRef.current?.();
        }
      }
    };

    tick();
    if (expiresAt > Date.now()) {
      timer = window.setInterval(tick, 1000);
    }

    return () => {
      if (timer !== undefined) {
        window.clearInterval(timer);
      }
    };
  }, [expiresAt]);

  if (remainingMs <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-status-error/15 px-3 py-1 text-xs font-semibold text-status-error">
        <SeaturaIcon name="clock" size={14} />
        Hold expired
      </span>
    );
  }

  const totalSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const urgent = totalSec <= 30;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums',
        urgent
          ? 'bg-coral-100 text-coral-700 border border-coral-200 dark:bg-coral/20 dark:text-coral-200 dark:border-coral/40'
          : 'bg-status-warning/15 text-moss border border-status-warning/30 dark:text-amber-300'
      )}
    >
      <SeaturaIcon name="clock" size={14} />
      {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')} remaining
    </span>
  );
};

