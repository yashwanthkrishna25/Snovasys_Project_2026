import React from 'react';
import { motion } from 'framer-motion';
import { Activity, ArrowUpRight, ShieldCheck, Sparkles } from 'lucide-react';

export interface BentoCallout {
  label: string;
  value: string;
  accent?: 'coral' | 'emerald' | 'amber' | 'cyan';
}

export interface BentoPillar {
  label: string;
  value: number;
  maxValue: number;
  displayValue?: string;
  color?: string;
}

export interface BentoFeedItem {
  id: string;
  title: string;
  detail: string;
  timeLabel?: string;
  status: 'success' | 'warning' | 'coral' | 'info';
}

interface SolarisDashboardVisualProps {
  role: 'attendee' | 'organizer' | 'admin';
  greeting: string;
  headlineStatLabel: string;
  headlineStatValue: string;
  headlineSubtext: string;
  accentCardTitle: string;
  accentCardValue: string;
  accentCardSubtitle: string;
  gaugeLabel: string;
  gaugePercent: number;
  gaugeDetailA: string;
  gaugeDetailB: string;
  callouts: [BentoCallout, BentoCallout, BentoCallout, BentoCallout];
  pillars: BentoPillar[];
  feedTitle: string;
  feedItems: BentoFeedItem[];
  waveValues?: number[];
}

const ACCENT_DOT: Record<NonNullable<BentoCallout['accent']>, string> = {
  coral: 'bg-coral',
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  cyan: 'bg-cyan-400',
};

const FEED_DOT: Record<BentoFeedItem['status'], string> = {
  success: 'bg-emerald-400',
  warning: 'bg-amber-400',
  coral: 'bg-coral',
  info: 'bg-cyan-400',
};

export const SolarisDashboardVisual: React.FC<SolarisDashboardVisualProps> = ({
  role,
  greeting,
  headlineStatLabel,
  headlineStatValue,
  headlineSubtext,
  accentCardTitle,
  accentCardValue,
  accentCardSubtitle,
  gaugeLabel,
  gaugePercent,
  gaugeDetailA,
  gaugeDetailB,
  callouts,
  pillars,
  feedTitle,
  feedItems,
  waveValues = [22, 41, 35, 64, 52, 84, 72, 92],
}) => {
  const safeGauge = Math.max(0, Math.min(100, Math.round(gaugePercent)));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (safeGauge / 100) * circumference;

  const wavePoints = React.useMemo(() => {
    const vals = waveValues.length >= 2 ? waveValues : [20, 45, 35, 70, 60, 85];
    const maxV = Math.max(1, ...vals);
    const width = 280;
    const height = 88;
    return vals.map((v, i) => ({
      x: (i / (vals.length - 1)) * width,
      y: height - 10 - (v / maxV) * (height - 24),
    }));
  }, [waveValues]);

  const wavePath = wavePoints
    .map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`))
    .join(' ');
  const waveArea = `${wavePath} L 280 88 L 0 88 Z`;

  const accentGradient =
    role === 'admin'
      ? 'from-[#FF5C7A] via-[#F43F5E] to-[#E11D48]'
      : role === 'organizer'
        ? 'from-[#F59E0B] via-[#EA580C] to-[#FF5C7A]'
        : 'from-[#0EA5E9] via-[#6366F1] to-[#FF5C7A]';

  return (
    <div className="space-y-5">
      {/* Row 1: Isometric 3D Hub (7 cols) + Accent KPI & Radial Ring (5 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Isometric 3D Venue / Architecture Hub */}
        <div className="card-editorial relative overflow-hidden p-5 sm:p-6 lg:col-span-7">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-coral/15 blur-3xl" />

          <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                Live {role === 'admin' ? 'Command' : role === 'organizer' ? 'Studio' : 'Pass'} Sync
              </span>
              <h2 className="mt-2 font-serif text-xl sm:text-2xl font-semibold text-moss">
                {greeting}
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">{headlineSubtext}</p>
            </div>

            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                {headlineStatLabel}
              </p>
              <p className="font-serif text-2xl sm:text-3xl font-bold text-moss tabular-nums">
                {headlineStatValue}
              </p>
            </div>
          </div>

          {/* 3D Isometric Animated Stage + Flowing Data Lines */}
          <div className="relative mt-4 flex min-h-[220px] items-center justify-center rounded-2xl border border-stone-200 bg-[#101511] p-4 dark:border-moss-800">
            <svg
              viewBox="0 0 460 220"
              className="h-48 w-full max-w-[460px]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="isoFloorGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#1E2820" />
                  <stop offset="100%" stopColor="#121813" />
                </linearGradient>
                <linearGradient id="isoStageGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FF5C7A" />
                  <stop offset="100%" stopColor="#F59E0B" />
                </linearGradient>
              </defs>

              {/* Flowing dashed telemetry connectors */}
              <motion.path
                d="M 85 52 L 195 102"
                stroke="#38BDF8"
                strokeWidth="1.6"
                strokeDasharray="5 5"
                animate={{ strokeDashoffset: [0, -20] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
              />
              <motion.path
                d="M 375 52 L 265 102"
                stroke="#10B981"
                strokeWidth="1.6"
                strokeDasharray="5 5"
                animate={{ strokeDashoffset: [0, -20] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
              />
              <motion.path
                d="M 90 172 L 195 126"
                stroke="#F59E0B"
                strokeWidth="1.6"
                strokeDasharray="5 5"
                animate={{ strokeDashoffset: [0, 20] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
              />
              <motion.path
                d="M 370 172 L 265 126"
                stroke="#FF5C7A"
                strokeWidth="1.6"
                strokeDasharray="5 5"
                animate={{ strokeDashoffset: [0, 20] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
              />

              {/* Outer Isometric Base */}
              <polygon
                points="230,42 360,110 230,178 100,110"
                fill="url(#isoFloorGrad)"
                stroke="#2E3B30"
                strokeWidth="1.5"
              />
              {/* 3D Side Skirt */}
              <polygon points="100,110 230,178 230,192 100,124" fill="#172018" />
              <polygon points="360,110 230,178 230,192 360,124" fill="#0F1510" />

              {/* Curved 3D Tiered Seating Arcs */}
              <path
                d="M 155 120 Q 230 156 305 120"
                fill="none"
                stroke="#10B981"
                strokeWidth="6"
                strokeLinecap="round"
                opacity="0.8"
              />
              <path
                d="M 172 108 Q 230 136 288 108"
                fill="none"
                stroke="#FF5C7A"
                strokeWidth="6"
                strokeLinecap="round"
                opacity="0.9"
              />

              {/* Elevated Isometric Glowing Stage Prism */}
              <motion.g
                animate={{ y: [0, -4, 0] }}
                transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
              >
                <polygon
                  points="230,68 272,90 230,112 188,90"
                  fill="url(#isoStageGrad)"
                  opacity="0.95"
                />
                <polygon points="188,90 230,112 230,122 188,100" fill="#D94664" />
                <polygon points="272,90 230,112 230,122 272,100" fill="#9F1239" />
              </motion.g>
            </svg>

            {/* 4 Corner Telemetry HUD Badges */}
            {callouts.map((c, idx) => {
              const posCls =
                idx === 0
                  ? 'left-2.5 top-2.5'
                  : idx === 1
                    ? 'right-2.5 top-2.5'
                    : idx === 2
                      ? 'left-2.5 bottom-2.5'
                      : 'right-2.5 bottom-2.5';
              return (
                <motion.div
                  key={c.label}
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.08 }}
                  className={`absolute ${posCls} rounded-xl border border-moss-700/90 bg-moss-950/90 px-2.5 py-1.5 backdrop-blur-md shadow-sm`}
                >
                  <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-stone-400">
                    <span className={`h-1.5 w-1.5 rounded-full ${ACCENT_DOT[c.accent || 'coral']}`} />
                    <span>{c.label}</span>
                  </div>
                  <p className="mt-0.5 font-mono text-xs font-bold text-white tabular-nums">
                    {c.value}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Right Stack: Accent Hero Card + Circular Gauge Card */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* Glowing Highlight Card (Solaris gold/coral style) */}
          <div
            className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${accentGradient} p-5 sm:p-6 text-white shadow-coral`}
          >
            <div className="pointer-events-none absolute -right-10 -bottom-10 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-white/85">
              <span>{accentCardTitle}</span>
              <Sparkles size={15} />
            </div>
            <p className="mt-3 font-serif text-3xl sm:text-4xl font-bold tabular-nums">
              {accentCardValue}
            </p>
            <p className="mt-1.5 text-xs text-white/90">{accentCardSubtitle}</p>
          </div>

          {/* Radial Donut Progress Card */}
          <div className="card-editorial flex flex-1 items-center justify-between gap-4 p-5">
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                {gaugeLabel}
              </p>
              <p className="font-serif text-xl font-semibold text-moss">{gaugeDetailA}</p>
              <p className="text-xs text-stone-500">{gaugeDetailB}</p>
              <span className="inline-flex items-center gap-1 rounded-full bg-status-success/15 px-2.5 py-0.5 text-[10px] font-semibold text-status-success">
                <ShieldCheck size={11} /> G1–G5 Verified
              </span>
            </div>

            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 84 84">
                <circle
                  cx="42"
                  cy="42"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="text-stone-200 dark:text-moss-800"
                />
                <motion.circle
                  cx="42"
                  cy="42"
                  r={radius}
                  fill="none"
                  stroke="#FF5C7A"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset }}
                  transition={{ duration: 0.9, ease: 'easeOut' }}
                />
              </svg>
              <span className="absolute font-mono text-base font-bold text-moss tabular-nums">
                {safeGauge}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Wave Area Chart (5 cols) + 3D Bevel Pillars (4 cols) + Live Feed (3 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Smooth Wave Chart */}
        <div className="card-editorial p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-coral">
                Demand Momentum
              </p>
              <h3 className="font-serif text-base sm:text-lg font-semibold text-moss">
                Live Booking Velocity
              </h3>
            </div>
            <ArrowUpRight size={16} className="text-emerald-400" />
          </div>

          <div className="mt-4">
            <svg viewBox="0 0 280 92" className="h-28 w-full overflow-visible">
              <defs>
                <linearGradient id={`waveGrad-${role}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF5C7A" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#FF5C7A" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path d={waveArea} fill={`url(#waveGrad-${role})`} />
              <motion.path
                d={wavePath}
                fill="none"
                stroke="#FF5C7A"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="420"
                initial={{ strokeDashoffset: 420, opacity: 0.4 }}
                animate={{ strokeDashoffset: 0, opacity: 1 }}
                transition={{ duration: 1.1, ease: 'easeOut' }}
              />
              {wavePoints.map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.2"
                  fill="#FF5C7A"
                  stroke="#0F1410"
                  strokeWidth="1.5"
                />
              ))}
            </svg>
            <div className="mt-1 flex justify-between text-[10px] font-mono text-stone-500">
              <span>T-7</span>
              <span>T-5</span>
              <span>T-3</span>
              <span>LIVE</span>
            </div>
          </div>
        </div>

        {/* 3D Shaded Vertical Pillars (Solaris billing bar style) */}
        <div className="card-editorial p-5 lg:col-span-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-coral">
            3D Bar Breakdown
          </p>
          <h3 className="font-serif text-base sm:text-lg font-semibold text-moss">
            {role === 'admin'
              ? 'Platform Telemetry'
              : role === 'organizer'
                ? 'Event Fill Comparison'
                : 'Your Seat Activity'}
          </h3>

          <div className="mt-4 flex h-32 items-end gap-2.5 pt-2">
            {pillars.slice(0, 5).map((p, idx) => {
              const pct =
                p.maxValue > 0 ? Math.min(100, Math.max(16, Math.round((p.value / p.maxValue) * 100))) : 20;
              const col = p.color || (idx % 2 === 0 ? '#10B981' : '#FF5C7A');
              return (
                <div key={p.label + idx} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono text-[10px] font-bold text-moss tabular-nums">
                    {p.displayValue ?? p.value}
                  </span>
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${pct}%` }}
                    transition={{ duration: 0.65, delay: idx * 0.08 }}
                    className="relative w-full max-w-[34px] rounded-t-lg shadow-sm"
                    style={{
                      background: `linear-gradient(135deg, ${col}, ${col}99)`,
                      boxShadow: `4px 0 0 rgba(0,0,0,0.22)`,
                    }}
                  >
                    <div
                      className="h-1.5 w-full rounded-t-lg opacity-80"
                      style={{ backgroundColor: '#ffffff44' }}
                    />
                  </motion.div>
                  <span className="max-w-full truncate text-[10px] text-stone-500">
                    {p.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Telemetry Activity Stream */}
        <div className="card-editorial p-5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-base font-semibold text-moss">{feedTitle}</h3>
            <Activity size={15} className="text-coral" />
          </div>
          <div className="mt-3.5 space-y-2.5">
            {feedItems.length === 0 ? (
              <p className="text-xs text-stone-500">Listening for live events…</p>
            ) : (
              feedItems.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2.5 rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-xs"
                >
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${FEED_DOT[item.status]}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-moss truncate">{item.title}</p>
                    <p className="text-[11px] text-stone-500 truncate">{item.detail}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
