import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import { Box, Eye, Grid3X3, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import * as THREE from 'three';
import {
  generateSeatLabels,
  MAX_INTERACTIVE_3D_SEATS,
  rowIndexToLabel,
  SEATS_PER_ROW,
  type SeatVisualStatus,
} from '@/utils/seatLayout';

interface ArenaSceneProps {
  mode?: 'hero' | 'detail';
  capacity?: number;
  availableSeats?: number;
  activeHeldSeats?: number;
  confirmedSeats?: number;
  heldSeatIds?: string[];
  confirmedSeatIds?: string[];
  selectedSeats?: string[];
  interactive?: boolean;
  defaultView?: '3d' | '2d';
  onToggleSeat?: (seatId: string) => void;
  onQuickPickBest?: () => void;
  className?: string;
}

function supportsWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

class ThreeErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

interface SeatNode {
  seatId: string;
  rowIdx: number;
  rowLabel: string;
  colNum: number;
  position: [number, number, number];
  rotationY: number;
  status: SeatVisualStatus;
}

function getSeatSightline(seat: SeatNode) {
  const centerDist = Math.abs(seat.colNum - 7.5);
  const score = Math.max(
    68,
    Math.min(98, Math.round(96 - centerDist * 2.6 - Math.abs(seat.rowIdx - 2) * 2.4))
  );
  const distanceM = Math.round(11 + seat.rowIdx * 2.4 + centerDist * 0.6);
  const angleDeg = Math.round(Math.max(5, 48 - centerDist * 4 - seat.rowIdx * 1.5));
  const elevationDeg = Math.round(4 + seat.rowIdx * 3.2);
  const label =
    score >= 90
      ? 'Excellent Centered View'
      : score >= 82
        ? 'Great Stage Sightline'
        : 'Elevated Balcony Angle';
  return { score, distanceM, angleDeg, elevationDeg, label };
}

function buildSeatNodes(params: {
  capacity: number;
  activeHeldSeats: number;
  confirmedSeats: number;
  heldSeatIds: string[];
  confirmedSeatIds: string[];
  selectedSeats: string[];
}): SeatNode[] {
  const {
    capacity,
    activeHeldSeats,
    confirmedSeats,
    heldSeatIds,
    confirmedSeatIds,
    selectedSeats,
  } = params;
  const labels = generateSeatLabels(Math.max(1, capacity), MAX_INTERACTIVE_3D_SEATS);
  const confirmedSet = new Set(confirmedSeatIds);
  const heldSet = new Set(heldSeatIds);
  const selectedSet = new Set(selectedSeats);

  let unnamedConfirmedLeft = Math.max(0, confirmedSeats - confirmedSet.size);
  let unnamedHeldLeft = Math.max(0, activeHeldSeats - heldSet.size);

  const rowCount = Math.ceil(labels.length / SEATS_PER_ROW);
  const nodes: SeatNode[] = [];

  for (let i = 0; i < labels.length; i++) {
    const seatId = labels[i];
    const row = Math.floor(i / SEATS_PER_ROW);
    const col = i % SEATS_PER_ROW;
    const seatsInThisRow =
      row === rowCount - 1 && labels.length % SEATS_PER_ROW !== 0
        ? labels.length % SEATS_PER_ROW
        : SEATS_PER_ROW;

    const radius = 3.05 + row * 0.68;
    const y = 0.22 + row * 0.23;
    const arcSpan = Math.PI * 0.64;
    const t = seatsInThisRow > 1 ? col / (seatsInThisRow - 1) - 0.5 : 0;
    // Split aisle gap in the center
    const aisleOffset = col >= 7 ? 0.14 : -0.14;
    const angle = t * arcSpan;
    const x = Math.sin(angle) * radius + aisleOffset;
    const z = Math.cos(angle) * radius - 1.5;

    let status: SeatVisualStatus = 'available';
    if (confirmedSet.has(seatId)) {
      status = 'confirmed';
    } else if (heldSet.has(seatId)) {
      status = 'held';
    } else if (selectedSet.has(seatId)) {
      status = 'selected';
    } else if (unnamedConfirmedLeft > 0) {
      status = 'confirmed';
      unnamedConfirmedLeft -= 1;
    } else if (unnamedHeldLeft > 0) {
      status = 'held';
      unnamedHeldLeft -= 1;
    }

    nodes.push({
      seatId,
      rowIdx: row,
      rowLabel: rowIndexToLabel(row),
      colNum: col + 1,
      position: [x, y, z],
      rotationY: angle,
      status,
    });
  }

  return nodes;
}

const SEAT_COLORS: Record<SeatVisualStatus, { fill: string; emissive: string; intensity: number }> = {
  available: { fill: '#10B981', emissive: '#10B981', intensity: 0.14 },
  selected: { fill: '#FF5C7A', emissive: '#FF5C7A', intensity: 0.95 },
  held: { fill: '#F59E0B', emissive: '#F59E0B', intensity: 0.35 },
  confirmed: { fill: '#272F27', emissive: '#000000', intensity: 0 },
};

const InteractiveSeatMesh: React.FC<{
  seat: SeatNode;
  interactive: boolean;
  hoveredSeatId: string | null;
  onHover: (seat: SeatNode | null) => void;
  onSelect: (seatId: string) => void;
}> = ({ seat, interactive, hoveredSeatId, onHover, onSelect }) => {
  const isHovered = hoveredSeatId === seat.seatId;
  const clickable = interactive && (seat.status === 'available' || seat.status === 'selected');
  const style = SEAT_COLORS[seat.status];
  const elevation = seat.status === 'selected' ? 0.11 : isHovered && clickable ? 0.06 : 0;

  return (
    <group
      position={[seat.position[0], seat.position[1] + elevation, seat.position[2]]}
      rotation={[0, seat.rotationY, 0]}
      scale={seat.status === 'selected' ? 1.15 : isHovered && clickable ? 1.09 : 1}
      onClick={(e) => {
        if (!clickable) return;
        e.stopPropagation();
        onSelect(seat.seatId);
      }}
      onPointerOver={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        document.body.style.cursor = clickable ? 'pointer' : 'not-allowed';
        onHover(seat);
      }}
      onPointerOut={() => {
        if (!interactive) return;
        document.body.style.cursor = 'auto';
        onHover(null);
      }}
    >
      <RoundedBox args={[0.27, 0.24, 0.24]} radius={0.05} smoothness={2} position={[0, 0.12, 0]}>
        <meshStandardMaterial
          color={isHovered && clickable && seat.status === 'available' ? '#34D399' : style.fill}
          emissive={style.emissive}
          emissiveIntensity={
            isHovered && clickable ? Math.max(0.65, style.intensity) : style.intensity
          }
          roughness={0.35}
          metalness={0.14}
        />
      </RoundedBox>
      <RoundedBox args={[0.28, 0.08, 0.27]} radius={0.03} smoothness={2} position={[0, 0.01, 0.04]}>
        <meshStandardMaterial color="#182019" roughness={0.7} />
      </RoundedBox>
    </group>
  );
};

const AuditoriumModel: React.FC<{
  mode: 'hero' | 'detail';
  seats: SeatNode[];
  interactive: boolean;
  hoveredSeatId: string | null;
  onHoverSeat: (seat: SeatNode | null) => void;
  onToggleSeat: (seatId: string) => void;
}> = ({ mode, seats, interactive, hoveredSeatId, onHoverSeat, onToggleSeat }) => {
  const groupRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.PointLight>(null);
  const pointerTarget = useRef({ x: 0, y: 0 });

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (haloRef.current) {
      haloRef.current.rotation.z = t * 0.25;
      haloRef.current.position.y = 1.45 + Math.sin(t * 1.4) * 0.08;
    }
    if (beamRef.current) {
      beamRef.current.position.x = Math.sin(t * 0.9) * 2.1;
      beamRef.current.intensity = 2.6 + Math.sin(t * 2.2) * 0.6;
    }
    if (!groupRef.current) return;
    if (mode === 'hero') {
      pointerTarget.current.x = THREE.MathUtils.lerp(
        pointerTarget.current.x,
        state.pointer.x * 0.2,
        delta * 2.8
      );
      pointerTarget.current.y = THREE.MathUtils.lerp(
        pointerTarget.current.y,
        state.pointer.y * 0.1,
        delta * 2.8
      );
      groupRef.current.rotation.y =
        -0.24 + pointerTarget.current.x + Math.sin(t * 0.35) * 0.07;
      groupRef.current.rotation.x = 0.08 - pointerTarget.current.y;
    }
  });

  return (
    <group ref={groupRef} position={[0, -0.8, 0]}>
      <pointLight
        ref={beamRef}
        position={[0, 2.8, -1.8]}
        intensity={2.8}
        color="#FF5C7A"
        distance={16}
      />

      <mesh position={[0, -0.15, 1.5]} receiveShadow>
        <cylinderGeometry args={[9.4, 9.8, 0.3, 48]} />
        <meshStandardMaterial color="#D9D3C9" roughness={0.85} metalness={0.05} />
      </mesh>

      <RoundedBox args={[5.8, 0.4, 2.6]} radius={0.12} smoothness={4} position={[0, 0.15, -2.8]}>
        <meshStandardMaterial color="#171D19" roughness={0.55} metalness={0.2} />
      </RoundedBox>

      <mesh position={[0, 0.36, -1.55]}>
        <boxGeometry args={[5.4, 0.05, 0.08]} />
        <meshStandardMaterial
          color="#FF5C7A"
          emissive="#FF5C7A"
          emissiveIntensity={1.4}
          roughness={0.2}
        />
      </mesh>

      <mesh ref={haloRef} position={[0, 1.45, -2.8]} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[1.55, 0.04, 12, 48]} />
        <meshStandardMaterial
          color="#FF9AB0"
          emissive="#FF5C7A"
          emissiveIntensity={0.8}
          roughness={0.25}
        />
      </mesh>

      <mesh position={[0, 1.4, -3.7]}>
        <torusGeometry args={[2.5, 0.09, 16, 48, Math.PI]} />
        <meshStandardMaterial
          color="#FF5C7A"
          emissive="#FF5C7A"
          emissiveIntensity={0.65}
          roughness={0.3}
        />
      </mesh>

      <mesh position={[0, 1.4, -3.82]}>
        <torusGeometry args={[2.85, 0.14, 16, 48, Math.PI]} />
        <meshStandardMaterial color="#222A22" roughness={0.6} metalness={0.25} />
      </mesh>

      {seats.map((seat) => (
        <InteractiveSeatMesh
          key={seat.seatId}
          seat={seat}
          interactive={interactive}
          hoveredSeatId={hoveredSeatId}
          onHover={onHoverSeat}
          onSelect={onToggleSeat}
        />
      ))}
    </group>
  );
};

export const InteractiveSeatMap2D: React.FC<{
  seats: SeatNode[];
  capacity: number;
  availableSeats: number;
  interactive?: boolean;
  onToggleSeat?: (seatId: string) => void;
  onHoverSeat?: (seat: SeatNode | null) => void;
}> = ({ seats, capacity, availableSeats, interactive = false, onToggleSeat, onHoverSeat }) => {
  const [zoom, setZoom] = useState(1);

  const rows = useMemo(() => {
    const grouped = new Map<string, SeatNode[]>();
    for (const s of seats) {
      const arr = grouped.get(s.rowLabel) ?? [];
      arr.push(s);
      grouped.set(s.rowLabel, arr);
    }
    return Array.from(grouped.entries());
  }, [seats]);

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-3xl bg-[#111512] p-4 sm:p-5 text-stone-100">
      <div className="flex items-center justify-between gap-2 text-[11px] text-stone-400">
        <span>Tap any green seat to reserve</span>
        <div className="flex items-center gap-1 rounded-full border border-moss-700 bg-moss-950/90 px-2 py-0.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out seat map"
            className="p-1 hover:text-white"
          >
            <ZoomOut size={13} />
          </button>
          <span className="font-mono text-[10px]">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in seat map"
            className="p-1 hover:text-white"
          >
            <ZoomIn size={13} />
          </button>
        </div>
      </div>

      {/* Scrollable 2D Seat Matrix with center aisle */}
      <div className="my-2 flex-1 overflow-auto py-2">
        <div
          className="mx-auto flex w-max flex-col items-center gap-1.5 transition-transform duration-200 origin-top"
          style={{ transform: `scale(${zoom})` }}
        >
          {rows.map(([rowLabel, rowSeats], rIdx) => {
            const leftWing = rowSeats.slice(0, 7);
            const rightWing = rowSeats.slice(7);
            return (
              <React.Fragment key={rowLabel}>
                {rIdx === 0 && (
                  <p className="mb-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-stone-400">
                    VIP / Stage Proximity Zone
                  </p>
                )}
                {rIdx === 3 && rows.length > 4 && (
                  <p className="mt-1.5 mb-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-stone-400">
                    Prime Tiered Seating
                  </p>
                )}
                <div className="flex items-center gap-1.5">
                  <span className="w-4 text-right font-mono text-[10px] font-bold text-stone-500">
                    {rowLabel}
                  </span>
                  <div className="flex gap-1">
                    {leftWing.map((seat) => {
                      const disabled =
                        !interactive || seat.status === 'confirmed' || seat.status === 'held';
                      const cls =
                        seat.status === 'selected'
                          ? 'border-coral bg-coral text-white shadow-coral scale-110'
                          : seat.status === 'held'
                            ? 'border-status-warning bg-status-warning/20 text-status-warning cursor-not-allowed'
                            : seat.status === 'confirmed'
                              ? 'border-moss-800 bg-moss-900 text-stone-600 cursor-not-allowed'
                              : 'border-emerald-500/80 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500 hover:text-moss-950 cursor-pointer';
                      return (
                        <button
                          key={seat.seatId}
                          type="button"
                          disabled={disabled}
                          title={`Seat ${seat.seatId} (${seat.status})`}
                          onMouseEnter={() => onHoverSeat?.(seat)}
                          onMouseLeave={() => onHoverSeat?.(null)}
                          onClick={() => !disabled && onToggleSeat?.(seat.seatId)}
                          className={`flex h-6 w-6 items-center justify-center rounded-md border font-mono text-[10px] font-bold transition-all ${cls}`}
                        >
                          {seat.colNum}
                        </button>
                      );
                    })}
                  </div>
                  <span className="w-4 sm:w-6" aria-hidden="true" />
                  <div className="flex gap-1">
                    {rightWing.map((seat) => {
                      const disabled =
                        !interactive || seat.status === 'confirmed' || seat.status === 'held';
                      const cls =
                        seat.status === 'selected'
                          ? 'border-coral bg-coral text-white shadow-coral scale-110'
                          : seat.status === 'held'
                            ? 'border-status-warning bg-status-warning/20 text-status-warning cursor-not-allowed'
                            : seat.status === 'confirmed'
                              ? 'border-moss-800 bg-moss-900 text-stone-600 cursor-not-allowed'
                              : 'border-emerald-500/80 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500 hover:text-moss-950 cursor-pointer';
                      return (
                        <button
                          key={seat.seatId}
                          type="button"
                          disabled={disabled}
                          title={`Seat ${seat.seatId} (${seat.status})`}
                          onMouseEnter={() => onHoverSeat?.(seat)}
                          onMouseLeave={() => onHoverSeat?.(null)}
                          onClick={() => !disabled && onToggleSeat?.(seat.seatId)}
                          className={`flex h-6 w-6 items-center justify-center rounded-md border font-mono text-[10px] font-bold transition-all ${cls}`}
                        >
                          {seat.colNum}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Curved Screen / Stage Bar at Bottom */}
      <div className="flex flex-col items-center pb-8 pt-1">
        <div className="h-1.5 w-60 max-w-full rounded-full bg-gradient-to-r from-transparent via-coral to-transparent shadow-coral" />
        <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.26em] text-stone-400">
          Stage / Screen Front &bull; {availableSeats}/{capacity} Open
        </span>
      </div>
    </div>
  );
};

export const EventArenaScene: React.FC<ArenaSceneProps> = ({
  mode = 'hero',
  capacity = 100,
  availableSeats = 72,
  activeHeldSeats = 8,
  confirmedSeats = 20,
  heldSeatIds = [],
  confirmedSeatIds = [],
  selectedSeats = [],
  interactive = false,
  defaultView = '3d',
  onToggleSeat,
  onQuickPickBest,
  className = 'h-[420px] w-full',
}) => {
  const [canRender3D, setCanRender3D] = useState(false);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(defaultView);
  const [hoveredSeat, setHoveredSeat] = useState<SeatNode | null>(null);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setCanRender3D(supportsWebGL() && !reduced);
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  const seats = useMemo(
    () =>
      buildSeatNodes({
        capacity,
        activeHeldSeats,
        confirmedSeats,
        heldSeatIds,
        confirmedSeatIds,
        selectedSeats,
      }),
    [capacity, activeHeldSeats, confirmedSeats, heldSeatIds, confirmedSeatIds, selectedSeats]
  );

  const inspectedSeat = useMemo(() => {
    if (hoveredSeat) return hoveredSeat;
    if (selectedSeats.length > 0) {
      return seats.find((s) => s.seatId === selectedSeats[selectedSeats.length - 1]) ?? null;
    }
    return null;
  }, [hoveredSeat, selectedSeats, seats]);

  const sightline = useMemo(
    () => (inspectedSeat ? getSeatSightline(inspectedSeat) : null),
    [inspectedSeat]
  );

  const mapFallback = (
    <InteractiveSeatMap2D
      seats={seats}
      capacity={capacity}
      availableSeats={availableSeats}
      interactive={interactive}
      onToggleSeat={onToggleSeat}
      onHoverSeat={setHoveredSeat}
    />
  );

  const show3D = canRender3D && viewMode === '3d';

  return (
    <div className="space-y-3">
      {interactive && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-full border border-stone-200 bg-stone-50 p-1 dark:border-moss-700 dark:bg-moss-900">
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                viewMode === '2d'
                  ? 'bg-coral text-white shadow-sm'
                  : 'text-moss hover:text-coral dark:text-stone-300'
              }`}
            >
              <Grid3X3 size={13} /> 2D Seat Map
            </button>
            <button
              type="button"
              disabled={!canRender3D}
              onClick={() => setViewMode('3d')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all disabled:opacity-40 ${
                show3D
                  ? 'bg-coral text-white shadow-sm'
                  : 'text-moss hover:text-coral dark:text-stone-300'
              }`}
            >
              <Box size={13} /> 3D Auditorium View
            </button>
          </div>

          {onQuickPickBest && (
            <button
              type="button"
              onClick={onQuickPickBest}
              className="btn-secondary py-1.5 px-3.5 text-xs"
            >
              <Sparkles size={13} className="text-coral" /> Best Seats
            </button>
          )}
        </div>
      )}

      <div className={`relative overflow-hidden rounded-3xl bg-moss-950 ${className}`}>
        {interactive && hoveredSeat && show3D && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-xl border border-moss-700 bg-moss-950/90 px-3 py-1.5 text-xs text-stone-100 backdrop-blur-md">
            <span className="font-mono font-bold text-coral">{hoveredSeat.seatId}</span>
            <span className="mx-1.5 text-stone-500">&bull;</span>
            <span>
              {hoveredSeat.status === 'available'
                ? 'Open — click to select'
                : hoveredSeat.status === 'selected'
                  ? 'Selected by you'
                  : hoveredSeat.status === 'held'
                    ? 'Locked by active hold'
                    : 'Booked / Paid'}
            </span>
          </div>
        )}

        {!show3D ? (
          mapFallback
        ) : (
          <ThreeErrorBoundary fallback={mapFallback}>
            <Suspense fallback={mapFallback}>
              <Canvas
                dpr={[1, 1.75]}
                camera={{
                  position: mode === 'hero' ? [0, 3.8, 8.2] : [0, 5.2, 9.8],
                  fov: 42,
                }}
                gl={{ antialias: true, powerPreference: 'high-performance' }}
              >
                <color attach="background" args={['#171D19']} />
                <fog attach="fog" args={['#171D19', 12, 26]} />
                <ambientLight intensity={0.82} />
                <directionalLight position={[5, 8, 5]} intensity={1.15} color="#FAF9F6" />
                <pointLight
                  position={[0, 2.5, -2.5]}
                  intensity={3.2}
                  color="#FF5C7A"
                  distance={14}
                />
                <pointLight position={[-4, 3, 3]} intensity={1.1} color="#D9D3C9" />

                <AuditoriumModel
                  mode={mode}
                  seats={seats}
                  interactive={interactive}
                  hoveredSeatId={hoveredSeat?.seatId ?? null}
                  onHoverSeat={setHoveredSeat}
                  onToggleSeat={(id) => onToggleSeat?.(id)}
                />

                {mode === 'detail' && (
                  <OrbitControls
                    enablePan={false}
                    minDistance={4.8}
                    maxDistance={15}
                    minPolarAngle={Math.PI / 7}
                    maxPolarAngle={Math.PI / 2.15}
                  />
                )}
              </Canvas>
            </Suspense>
          </ThreeErrorBoundary>
        )}

        {/* Legend overlay */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-moss-950/85 px-3.5 py-2 text-[11px] text-stone-200 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Open
            </span>
            {interactive && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-coral" /> Selected
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-status-warning" /> Locked (Hold)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-moss-700 border border-stone-400/30" /> Booked
            </span>
          </div>
          {mode === 'detail' && show3D && (
            <span className="text-stone-400">
              {interactive ? 'Click seat to pick • Drag to orbit' : 'Drag to orbit • Scroll to zoom'}
            </span>
          )}
        </div>
      </div>

      {/* Interactive Seat Sightline Card (2D -> 3D View Inspection) */}
      {interactive && inspectedSeat && sightline && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs dark:border-moss-700 dark:bg-moss-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-emerald-500 font-mono text-xs font-bold text-emerald-500 tabular-nums">
              {sightline.score}
            </div>
            <div>
              <p className="font-semibold text-moss dark:text-stone-100">
                Seat <span className="font-mono text-coral">{inspectedSeat.seatId}</span> &bull;{' '}
                {sightline.label}
              </p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Stage distance ~{sightline.distanceM}m &bull; View angle {sightline.angleDeg}&deg;
                &bull; Elevation {sightline.elevationDeg}&deg;
              </p>
            </div>
          </div>

          {canRender3D && viewMode === '2d' && (
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className="btn-coral py-1.5 px-3.5 text-[11px]"
            >
              <Eye size={13} /> See in 3D View
            </button>
          )}
        </div>
      )}
    </div>
  );
};
