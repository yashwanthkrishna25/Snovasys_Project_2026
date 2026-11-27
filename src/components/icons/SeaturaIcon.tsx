import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Heart,
  Home,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Search,
  Settings,
  Ticket,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { AnimationItem } from 'lottie-web';
import { cn } from '@/utils/cn';

export type SeaturaIconName =
  | 'home'
  | 'search'
  | 'calendar'
  | 'ticket'
  | 'booking'
  | 'heart'
  | 'user'
  | 'settings'
  | 'bell'
  | 'location'
  | 'clock'
  | 'success'
  | 'error'
  | 'loading'
  | 'dashboard'
  | 'analytics'
  | 'users'
  | 'logout';

const FALLBACK_ICON_MAP: Record<SeaturaIconName, LucideIcon> = {
  home: Home,
  search: Search,
  calendar: Calendar,
  ticket: Ticket,
  booking: Activity,
  heart: Heart,
  user: User,
  settings: Settings,
  bell: Bell,
  location: MapPin,
  clock: Clock,
  success: CheckCircle2,
  error: AlertCircle,
  loading: Loader2,
  dashboard: LayoutDashboard,
  analytics: BarChart3,
  users: Users,
  logout: LogOut,
};

/**
 * Registry for locally stored licensed Lordicon Lottie JSON payloads.
 * Drop licensed Lordicon JSON files into `src/assets/lordicon/` and import them here
 * to enable Lottie playback; otherwise graceful static/micro-interactive SVG fallbacks render.
 */
const LORDICON_ANIMATIONS: Partial<Record<SeaturaIconName, object>> = {};

export interface SeaturaIconProps {
  name: SeaturaIconName;
  size?: number;
  className?: string;
  trigger?: 'hover' | 'mount' | 'loop' | 'none';
  label?: string;
}

/**
 * Reusable Lordicon-compatible icon component with prefers-reduced-motion support
 * and crisp SVG fallbacks when a licensed Lordicon Lottie JSON asset is not bundled.
 */
export const SeaturaIcon: React.FC<SeaturaIconProps> = ({
  name,
  size = 20,
  className,
  trigger = 'hover',
  label,
}) => {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const animRef = useRef<AnimationItem | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const lottieData = LORDICON_ANIMATIONS[name];
  const FallbackSvg = FALLBACK_ICON_MAP[name];

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  useEffect(() => {
    if (!lottieData || !containerRef.current || reducedMotion) return;

    let cancelled = false;
    import('lottie-web')
      .then((mod) => {
        if (cancelled || !containerRef.current) return;
        animRef.current = mod.default.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: trigger === 'loop',
          autoplay: trigger === 'mount' || trigger === 'loop',
          animationData: lottieData,
        });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      animRef.current?.destroy();
      animRef.current = null;
    };
  }, [lottieData, trigger, reducedMotion]);

  const handleMouseEnter = () => {
    if (animRef.current && trigger === 'hover' && !reducedMotion) {
      animRef.current.goToAndPlay(0, true);
    }
  };

  if (lottieData && !reducedMotion) {
    return (
      <span
        ref={containerRef}
        onMouseEnter={handleMouseEnter}
        style={{ width: size, height: size }}
        className={cn('inline-flex items-center justify-center shrink-0', className)}
        aria-label={label}
        aria-hidden={!label}
      />
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center shrink-0 transition-transform duration-200',
        trigger === 'hover' && !reducedMotion && 'group-hover:scale-110',
        name === 'loading' && !reducedMotion && 'animate-spin',
        className
      )}
      aria-label={label}
      aria-hidden={!label}
    >
      <FallbackSvg size={size} strokeWidth={1.75} />
    </span>
  );
};

