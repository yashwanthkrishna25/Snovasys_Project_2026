import React, { useId } from 'react';
import { cn } from '@/utils/cn';

export interface SeaturaLogoProps {
  variant?: 'full' | 'horizontal' | 'compact' | 'mark';
  theme?: 'light' | 'dark';
  className?: string;
  showTagline?: boolean;
}

/**
 * Original SEATURA SVG brand logo featuring the tilted moss-black geometric ticket,
 * three coral-pink vertical auditorium seats, orbital arc, and sparkle accent.
 */
export const SeaturaLogo: React.FC<SeaturaLogoProps> = ({
  variant = 'horizontal',
  theme = 'light',
  className,
  showTagline = false,
}) => {
  const rawId = useId();
  const gradId = `seaturaSeatGrad-${rawId.replace(/:/g, '')}`;
  const wordmarkColor = theme === 'dark' ? '#F4F1EC' : '#222A22';
  const taglineColor = theme === 'dark' ? '#BFB7AA' : '#77746E';
  const ticketFill = theme === 'dark' ? '#171D19' : '#222A22';
  const ticketStroke = theme === 'dark' ? '#3D493D' : '#2E382E';

  const emblem = (
    <svg
      viewBox="0 0 72 64"
      fill="none"
      aria-hidden="true"
      className={cn(
        variant === 'compact' || variant === 'mark' ? 'h-9 w-10' : 'h-10 w-11 shrink-0'
      )}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FF889F" />
          <stop offset="100%" stopColor="#FF5C7A" />
        </linearGradient>
      </defs>
      <g transform="rotate(-8 34 32)">
        <path
          d="M11 20a4.5 4.5 0 0 1 4.5-4.5h36a4.5 4.5 0 0 1 4.5 4.5v5a3.5 3.5 0 0 0 0 7v5a4.5 4.5 0 0 1-4.5 4.5h-36A4.5 4.5 0 0 1 11 37v-5a3.5 3.5 0 0 0 0-7v-5Z"
          fill={ticketFill}
          stroke={ticketStroke}
          strokeWidth="1.5"
        />
        {/* Three vertical auditorium seat silhouettes */}
        <rect x="19" y="21.5" width="7.5" height="12" rx="3.2" fill={`url(#${gradId})`} />
        <rect x="29.5" y="18" width="8" height="15.5" rx="3.5" fill={`url(#${gradId})`} />
        <rect x="40.5" y="21.5" width="7.5" height="12" rx="3.2" fill={`url(#${gradId})`} />
        {/* Seat cushions */}
        <rect x="18.2" y="34" width="9" height="4" rx="2" fill="#FF9AB0" />
        <rect x="29" y="34" width="9" height="4" rx="2" fill="#FF9AB0" />
        <rect x="39.8" y="34" width="9" height="4" rx="2" fill="#FF9AB0" />
      </g>
      {/* Orbital coral swoop */}
      <path
        d="M8 46.5c10 8 42 7.5 52-9.5"
        stroke="#FF5C7A"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* 4-point sparkle */}
      <path
        d="M57 8l1.4 3.8L62.2 13.2l-3.8 1.4L57 18.4l-1.4-3.8-3.8-1.4 3.8-1.4L57 8Z"
        fill="#FF5C7A"
      />
    </svg>
  );

  if (variant === 'compact' || variant === 'mark') {
    return (
      <span className={cn('inline-flex items-center justify-center', className)} aria-label="SEATURA">
        {emblem}
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-3 select-none',
        variant === 'full' && 'flex-col gap-2 text-center',
        className
      )}
    >
      {emblem}
      <span className="flex flex-col">
        <span
          className="font-sans text-xl font-bold tracking-[0.18em] leading-none inline-flex items-center"
          style={{ color: wordmarkColor }}
        >
          SE
          <span className="relative inline-flex items-center justify-center mx-[1px]">
            A
            <span
              className="absolute bottom-[3px] h-1.5 w-1.5 rotate-45 bg-coral"
              aria-hidden="true"
            />
          </span>
          TURA
        </span>
        {(showTagline || variant === 'full') && (
          <span
            className="mt-1.5 flex items-center gap-2 text-[9px] font-semibold tracking-[0.26em] uppercase"
            style={{ color: taglineColor }}
          >
            <span className="h-px w-4 bg-coral/70" aria-hidden="true" />
            EVERY SEAT. EVERY MOMENT.
            <span className="h-px w-4 bg-coral/70" aria-hidden="true" />
          </span>
        )}
      </span>
    </span>
  );
};

export const SeaturaLoader: React.FC<{ label?: string; className?: string }> = ({
  label = 'Loading SEATURA…',
  className,
}) => {
  return (
    <div
      className={cn('flex flex-col items-center justify-center gap-3 py-10', className)}
      role="status"
      aria-live="polite"
    >
      <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-moss shadow-card">
        <div className="flex items-end gap-1.5">
          <span className="h-4 w-2 rounded-full bg-coral animate-pulse" />
          <span className="h-6 w-2 rounded-full bg-coral-400 animate-pulse [animation-delay:150ms]" />
          <span className="h-4 w-2 rounded-full bg-coral animate-pulse [animation-delay:300ms]" />
        </div>
      </div>
      <span className="text-xs font-medium tracking-wide text-stone-600">{label}</span>
    </div>
  );
};

