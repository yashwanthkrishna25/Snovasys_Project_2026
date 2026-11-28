import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, ArrowUpRight, Box, Eye, ShieldCheck, Sparkles } from 'lucide-react';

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
  waveValues = [28, 42, 39, 64, 58, 82, 76, 94],
}) => {
  const [stageView, setStageView] = useState<'hall' | 'flow'>('hall');
  const clampedPercent = Math.max(0, Math.min(100, Math.round(gaugePercent)));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedPercent / 100);

  const maxWave = Math.max(1, ...waveValues);
  const wavePoints = waveValues.map((v, i) => {
    const x = 14 + (i / Math.max(1, waveValues.length - 1)) * 252;
    const y = 78 - (v / maxWave) * 58;
    return { x, y };
  });
  const wavePath = wavePoints
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const waveArea = `${wavePath} L ${wavePoints[wavePoints.length - 1]?.x ?? 266} 88 L 14 88 Z`;

  const accentGradient =
    role === 'admin'
      ? 'from-coral via-[#F43F5E] to-amber-500'
      : role === 'organizer'
        ? 'from-emerald-500 via-teal-500 to-cyan-500'
        : 'from-coral via-rose-500 to-orange-400';

  const pillBadge =
    role === 'admin'
      ? 'Global 3D Command Sync'
      : role === 'organizer'
        ? 'Studio 3D Venue Sync'
        : 'Live 3D Pass Telemetry';

  return (
    <section className="min-w-0 w-full space-y-5">
      {/* TOP SOLARIS-STYLE HERO BENTO */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Main 3D Architectural Auditorium Hall Card */}
        <div className="card-editorial min-w-0 relative overflow-hidden p-4 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-status-success/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-status-success">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-status-success" />
                  {pillBadge}
                </span>
                <div className="inline-flex rounded-full border border-stone-200 bg-stone-50 p-0.5 dark:border-moss-700 dark:bg-moss-900">
                  <button
                    type="button"
                    onClick={() => setStageView('hall')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition ${
                      stageView === 'hall'
                        ? 'bg-coral text-white'
                        : 'text-stone-500 hover:text-moss dark:text-stone-300'
                    }`}
                  >
                    <Box size={10} /> 3D Hall
                  </button>
                  <button
                    type="button"
                    onClick={() => setStageView('flow')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition ${
                      stageView === 'flow'
                        ? 'bg-coral text-white'
                        : 'text-stone-500 hover:text-moss dark:text-stone-300'
                    }`}
                  >
                    <Eye size={10} /> Seat Flow
                  </button>
                </div>
              </div>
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

          {/* 3D Architectural Auditorium Hall + Live Telemetry Stage */}
          <div
            className="relative mt-4 flex min-h-[248px] items-center justify-center overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-b from-[#171110] via-[#101512] to-[#0B0E0C] p-4 dark:border-moss-800"
            style={{ perspective: '900px' }}
          >
            {/* Atmospheric Spotlight Ceiling Cone */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-amber-500/10 via-coral/5 to-transparent" />

            {stageView === 'hall' ? (
              <svg
                viewBox="0 0 460 225"
                className="h-52 w-full max-w-[460px] drop-shadow-2xl"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`hallScreen-${role}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#1E293B" />
                    <stop offset="45%" stopColor="#FF5C7A" stopOpacity="0.65" />
                    <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.55" />
                  </linearGradient>
                  <linearGradient id={`hallFloor-${role}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#261717" />
                    <stop offset="100%" stopColor="#0E1310" />
                  </linearGradient>
                  <linearGradient id={`spotBeam-${role}`} x1="0.5" y1="0" x2="0.5" y2="1">
                    <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#FF5C7A" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Ceiling Downlights & Cones */}
                {[175, 230, 285].map((cx, i) => (
                  <g key={cx}>
                    <polygon
                      points={`${cx},12 ${cx - 28},112 ${cx + 28},112`}
                      fill={`url(#spotBeam-${role})`}
                    />
                    <motion.circle
                      cx={cx}
                      cy="12"
                      r="3.2"
                      fill="#FDE68A"
                      animate={{ opacity: [0.6, 1, 0.6] }}
                      transition={{ duration: 2.2, delay: i * 0.35, repeat: Infinity }}
                    />
                  </g>
                ))}

                {/* Acoustic Side Wall Slats */}
                <path d="M 48 34 L 118 46 L 118 145 L 48 168 Z" fill="#1C1413" stroke="#3B2420" />
                <path d="M 412 34 L 342 46 L 342 145 L 412 168 Z" fill="#1C1413" stroke="#3B2420" />
                {[62, 78, 94].map((x) => (
                  <line key={x} x1={x} y1="42" x2={x} y2="156" stroke="#4A2824" strokeWidth="2" />
                ))}
                {[398, 382, 366].map((x) => (
                  <line key={x} x1={x} y1="42" x2={x} y2="156" stroke="#4A2824" strokeWidth="2" />
                ))}

                {/* Glowing Green EXIT Sign */}
                <rect x="60" y="106" width="22" height="9" rx="2" fill="#059669" />
                <text x="71" y="113" textAnchor="middle" fontSize="5.5" fill="#ECFDF5" fontWeight="bold">
                  EXIT
                </text>

                {/* Main Curved 3D Cinema / Concert Screen */}
                <motion.rect
                  x="126"
                  y="34"
                  width="208"
                  height="88"
                  rx="6"
                  fill={`url(#hallScreen-${role})`}
                  stroke="#FB7185"
                  strokeOpacity="0.65"
                  strokeWidth="1.8"
                  animate={{ opacity: [0.88, 1, 0.88] }}
                  transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
                />
                {/* Screen Stage Waveform Bars */}
                {[156, 174, 192, 210, 228, 246, 264, 282, 300].map((bx, idx) => (
                  <motion.rect
                    key={bx}
                    x={bx}
                    y={72 - (idx % 3) * 8}
                    width="8"
                    height={22 + (idx % 4) * 7}
                    rx="3"
                    fill="#FFFFFF"
                    fillOpacity="0.24"
                    animate={{ scaleY: [0.7, 1.2, 0.7] }}
                    transition={{
                      duration: 1.5,
                      delay: idx * 0.12,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                ))}

                {/* Sloped Theater Seating Bowl Floor */}
                <polygon points="96,138 364,138 410,214 50,214" fill={`url(#hallFloor-${role})`} />

                {/* Curved Velvet Seat Rows (Back -> Front Perspective) */}
                {[
                  { y: 147, rx: 120, color: '#10B981', strokeW: 6 },
                  { y: 162, rx: 138, color: '#10B981', strokeW: 7 },
                  { y: 178, rx: 155, color: '#FF5C7A', strokeW: 8 },
                  { y: 196, rx: 172, color: '#F59E0B', strokeW: 9 },
                ].map((tier, idx) => (
                  <path
                    key={tier.y}
                    d={`M ${230 - tier.rx} ${tier.y} Q 230 ${tier.y + 18 + idx * 2} ${230 + tier.rx} ${tier.y}`}
                    fill="none"
                    stroke={tier.color}
                    strokeWidth={tier.strokeW}
                    strokeLinecap="round"
                    strokeDasharray="11 6"
                    opacity={0.88}
                  />
                ))}

                {/* Center Aisle Light Strip */}
                <line
                  x1="230"
                  y1="142"
                  x2="230"
                  y2="212"
                  stroke="#FDE68A"
                  strokeWidth="1.5"
                  strokeDasharray="4 5"
                  opacity="0.45"
                />
              </svg>
            ) : (
              <svg
                viewBox="0 0 460 225"
                className="h-52 w-full max-w-[460px]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`isoFloor-${role}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#1E2820" />
                    <stop offset="100%" stopColor="#121813" />
                  </linearGradient>
                  <linearGradient id={`isoStage-${role}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FF5C7A" />
                    <stop offset="100%" stopColor="#F59E0B" />
                  </linearGradient>
                </defs>
                <motion.path
                  d="M 85 52 L 195 102"
                  stroke="#38BDF8"
                  strokeWidth="1.8"
                  strokeDasharray="5 5"
                  animate={{ strokeDashoffset: [0, -20] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                />
                <motion.path
                  d="M 375 52 L 265 102"
                  stroke="#10B981"
                  strokeWidth="1.8"
                  strokeDasharray="5 5"
                  animate={{ strokeDashoffset: [0, -20] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                />
                <motion.path
                  d="M 90 172 L 195 126"
                  stroke="#F59E0B"
                  strokeWidth="1.8"
                  strokeDasharray="5 5"
                  animate={{ strokeDashoffset: [0, 20] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                />
                <motion.path
                  d="M 370 172 L 265 126"
                  stroke="#FF5C7A"
                  strokeWidth="1.8"
                  strokeDasharray="5 5"
                  animate={{ strokeDashoffset: [0, 20] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                />
                <polygon
                  points="230,42 360,110 230,178 100,110"
                  fill={`url(#isoFloor-${role})`}
                  stroke="#2E3B30"
                  strokeWidth="1.5"
                />
                <polygon points="100,110 230,178 230,192 100,124" fill="#172018" />
                <polygon points="360,110 230,178 230,192 360,124" fill="#0F1510" />
                <motion.g
                  animate={{ y: [0, -4, 0] }}
                  transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <polygon
                    points="230,68 272,90 230,112 188,90"
                    fill={`url(#isoStage-${role})`}
                    opacity="0.95"
                  />
                  <polygon points="188,90 230,112 230,122 188,100" fill="#D94664" />
                  <polygon points="272,90 230,112 230,122 272,100" fill="#9F1239" />
                </motion.g>
              </svg>
            )}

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
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-5">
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
                  animate={{ strokeDashoffset: dashOffset }}
                  transition={{ duration: 1, ease: 'easeOut' }}
                />
              </svg>
              <span className="absolute font-mono text-base font-bold text-moss tabular-nums">
                {clampedPercent}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM 3-COLUMN ANALYTICS BENTO */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="card-editorial p-5 lg:col-span-4">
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
            {pillars.slice(0, 6).map((bar, idx) => {
              const pct = Math.max(
                10,
                Math.min(100, Math.round((bar.value / Math.max(1, bar.maxValue)) * 100))
              );
              const color = bar.color || (idx % 2 === 0 ? '#FF5C7A' : '#10B981');
              return (
                <div key={bar.label} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-mono font-semibold text-stone-500 tabular-nums">
                    {bar.displayValue ?? bar.value}
                  </span>
                  <motion.div
                    initial={{ height: '8%' }}
                    animate={{ height: `${pct}%` }}
                    transition={{ duration: 0.7, delay: idx * 0.08 }}
                    className="w-full max-w-[34px] rounded-t-lg shadow-inner"
                    style={{
                      background: `linear-gradient(135deg, ${color}, ${color}99)`,
                      boxShadow: `inset -3px 0 0 rgba(0,0,0,0.22), 0 4px 12px ${color}33`,
                    }}
                  />
                  <span className="w-full truncate text-center text-[10px] text-stone-500">
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card-editorial p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-coral">
                Real-Time Stream
              </p>
              <h3 className="font-serif text-base sm:text-lg font-semibold text-moss">
                {feedTitle}
              </h3>
            </div>
            <Activity size={15} className="text-coral animate-pulse" />
          </div>

          <div className="mt-3 space-y-2.5">
            {feedItems.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-500">
                Waiting for live seat locks or bookings...
              </p>
            ) : (
              feedItems.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-stone-50/70 px-3 py-2 text-xs dark:border-moss-800 dark:bg-moss-950/60"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${FEED_DOT[item.status]}`} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-moss">{item.title}</p>
                      <p className="truncate text-[11px] text-stone-500">{item.detail}</p>
                    </div>
                  </div>
                  {item.timeLabel && (
                    <span className="shrink-0 font-mono text-[10px] text-stone-400 tabular-nums">
                      {item.timeLabel}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
